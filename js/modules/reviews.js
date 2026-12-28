/* ==========================================================================
   Reseñas con Firebase Firestore y moderación
   - Las reseñas nuevas se guardan con status "pending".
   - Solo se muestran las que tienen status "approved".
   - Las de Facebook (source "facebook") las trae la función syncFacebookReviews
     (firebase/FACEBOOK.md). Facebook no usa estrellas: salen con la etiqueta
     "Recommended on Facebook" y no cuentan para el promedio.
   - Para aprobar: Firebase Console > Firestore > reviews > cambiar status.
   - Si FIREBASE_CONFIG está vacío, se muestra el estado vacío y el
     formulario avisa que aún no está conectado (boceto).
   ========================================================================== */
import { REVIEWS } from '../config.js';
import { isConfigured, getDb, getAppCheckToken } from './firebase.js';
import { t, getLang } from './i18n.js';
import { cleanText } from './sanitize.js';
import { setFieldError, setBusy, setStatus, clearStatus, focusFirstInvalid, looksLikeSpam, isOffline, validateOnBlur, isPersonName, lettersOnly } from './form-utils.js';

const NAME_MAX = 60;
const COMMENT_MAX = 1000;

const REVIEW_VALIDATORS = {
  name: (field) => (isPersonName(cleanText(field.value, NAME_MAX)) ? '' : t('Enter your name using letters only (at least 2).')),
  comment: (field) =>
    (cleanText(field.value, COMMENT_MAX, { multiline: true }).length >= 10 ? '' : t('Write at least 10 characters about your service.')),
};

/* Límite por navegador: como mucho 3 reseñas por día y una cada 2 minutos. No frena
   a un bot (borra el almacenamiento); frena el doble clic y el envío repetido. El
   límite que sí importa es el del servidor: ver functions/ y firebase/SEGURIDAD.md. */
const LOG_KEY = 'mtah-review-log';
const DAY = 24 * 60 * 60 * 1000;

function recentSends() {
  try {
    const list = JSON.parse(localStorage.getItem(LOG_KEY) || '[]');
    return Array.isArray(list) ? list.filter((time) => Number.isFinite(time) && Date.now() - time < DAY) : [];
  } catch {
    return [];
  }
}

function tooManySends() {
  const list = recentSends();
  return list.length >= 3 || (list.length > 0 && Date.now() - Math.max(...list) < 2 * 60 * 1000);
}

function logSend() {
  try {
    localStorage.setItem(LOG_KEY, JSON.stringify([...recentSends(), Date.now()]));
  } catch { /* sin almacenamiento */ }
}

const COLLECTION = 'reviews';
const MAX_SHOWN = 20;
const HERO_MIN_REVIEWS = 3;
const ICON = 'assets/icons/sprite.svg#i-star';
const FB_ICON = 'assets/icons/sprite.svg#i-facebook';

const hasStars = (review) => Number.isInteger(review.rating) && review.rating >= 1 && review.rating <= 5;

function starsMarkup(container, rating) {
  container.replaceChildren();
  for (let i = 1; i <= 5; i += 1) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', i <= Math.round(rating) ? 'icon' : 'icon is-empty');
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', ICON);
    svg.append(use);
    container.append(svg);
  }
}

const dateFormat = {
  format: (date) => new Intl.DateTimeFormat(getLang() === 'es' ? 'es' : 'en-US', { month: 'long', year: 'numeric' }).format(date),
};

/** Crea una reseña con textContent (nunca innerHTML: evita inyección de código). */
function renderReview(review) {
  const li = document.createElement('li');
  li.className = 'review';

  const head = document.createElement('div');
  head.className = 'review__head';
  const name = document.createElement('p');
  name.className = 'review__name';
  name.textContent = review.name || t('Facebook user');
  head.append(name);

  if (review.createdAt?.toDate) {
    const time = document.createElement('time');
    time.className = 'review__date';
    const date = review.createdAt.toDate();
    time.dateTime = date.toISOString();
    time.textContent = dateFormat.format(date);
    head.append(time);
  }

  const text = document.createElement('p');
  text.className = 'review__text';
  text.textContent = review.comment;

  const parts = [head];
  if (hasStars(review)) {
    const stars = document.createElement('span');
    stars.className = 'stars';
    stars.setAttribute('role', 'img');
    stars.setAttribute('aria-label', t('{n} out of 5 stars', { n: review.rating }));
    starsMarkup(stars, review.rating);
    parts.push(stars);
  }
  if (review.source === 'facebook') {
    const badge = document.createElement('p');
    badge.className = 'review__source';
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'icon');
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', FB_ICON);
    svg.append(use);
    const label = document.createElement('span');
    label.textContent = t(review.recommended === false ? 'Review on Facebook' : 'Recommended on Facebook');
    badge.append(svg, label);
    parts.push(badge);
  }
  li.append(...parts, text);
  return li;
}

async function loadReviews(ui) {
  if (!isConfigured()) return;
  ui.loading.hidden = false;
  ui.empty.hidden = true;
  if (ui.error) ui.error.hidden = true;

  try {
    const { db, fs } = await getDb();
    const q = fs.query(
      fs.collection(db, COLLECTION),
      fs.where('status', '==', 'approved'),
      fs.orderBy('createdAt', 'desc'),
      fs.limit(MAX_SHOWN)
    );
    const snapshot = await fs.getDocs(q);
    const reviews = snapshot.docs.map((doc) => doc.data());

    ui.list.replaceChildren(...reviews.map(renderReview));
    ui.empty.hidden = reviews.length > 0;

    if (reviews.length) {
      // El promedio solo con las que tienen estrellas (las de Facebook son "recomienda", sin número)
      const rated = reviews.filter(hasStars);
      const avg = rated.length ? rated.reduce((sum, r) => sum + r.rating, 0) / rated.length : 0;
      const countText = t(reviews.length === 1 ? '{n} review' : '{n} reviews', { n: reviews.length });
      ui.avg.hidden = !rated.length;
      ui.stars.hidden = !rated.length;
      ui.avg.textContent = rated.length ? avg.toFixed(1) : '';
      if (rated.length) starsMarkup(ui.stars, avg);
      ui.count.textContent = countText;
      ui.summary.hidden = false;

      // Prueba social en el hero, solo con datos reales y suficientes (reseñas con estrellas)
      if (ui.hero && rated.length >= HERO_MIN_REVIEWS) {
        ui.heroAvg.textContent = t('{avg} out of 5', { avg: avg.toFixed(1) });
        ui.heroCount.textContent = `${t(rated.length === 1 ? '{n} review' : '{n} reviews', { n: rated.length })} ${t('from customers')}`;
        starsMarkup(ui.heroStars, avg);
        ui.hero.hidden = false;
      }
    }
  } catch (error) {
    console.error('Reviews:', error);
    // Un fallo de carga no es "sin reseñas": se avisa y se deja reintentar
    if (ui.error) ui.error.hidden = false;
    else ui.empty.hidden = false;
  } finally {
    ui.loading.hidden = true;
  }
}

const RATING_TEXT = ['Select 1 to 5 stars', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'];

/** Envío por la función del servidor (límite por IP, validación y CORS del lado del servidor). */
async function sendToFunction(review) {
  const headers = { 'Content-Type': 'application/json' };
  const token = await getAppCheckToken();
  if (token) headers['X-Firebase-AppCheck'] = token;
  const response = await fetch(REVIEWS.endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(review),
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  });
  if (!response.ok) throw Object.assign(new Error(`HTTP ${response.status}`), { status: response.status });
}

function initForm(form) {
  const startedAt = Date.now();
  const button = form.querySelector('[type="submit"]');
  const ratingText = form.querySelector('[data-rating-text]');
  const ratingError = form.querySelector('#review-rating-error');

  validateOnBlur(form, REVIEW_VALIDATORS);
  lettersOnly(form.elements.name);

  // Quita el error en cuanto la persona corrige el campo
  form.addEventListener('input', (event) => {
    const field = event.target;
    const check = REVIEW_VALIDATORS[field.name];
    if (check && field.getAttribute('aria-invalid') === 'true' && !check(field)) {
      setFieldError(field, '');
    }
  });

  form.addEventListener('change', (event) => {
    if (event.target.name === 'rating') {
      ratingText.textContent = t('{n} of 5: {label}', { n: event.target.value, label: t(RATING_TEXT[event.target.value]) });
      ratingError.textContent = '';
    }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearStatus(form);

    const name = form.elements.name;
    const comment = form.elements.comment;
    const rating = Number(form.elements.rating.value);

    const nameError = REVIEW_VALIDATORS.name(name);
    const commentError = REVIEW_VALIDATORS.comment(comment);
    const nameOk = !nameError;
    const commentOk = !commentError;
    setFieldError(name, nameError);
    setFieldError(comment, commentError);
    ratingError.textContent = rating ? '' : t('Choose a rating from 1 to 5 stars.');

    if (!nameOk || !commentOk || !rating) {
      if (!rating && nameOk && commentOk) form.querySelector('#star-1').focus();
      else focusFirstInvalid(form);
      return;
    }

    const done = () => {
      // Confirmación con detalle: quién, cuántas estrellas, qué dijo y qué sigue
      const who = cleanText(name.value, NAME_MAX);
      const said = cleanText(comment.value, 90);
      const more = comment.value.trim().length > 90 ? '…' : '';
      setStatus(form, 'success', t('Thank you, {name}. We received your {n}-star review: "{text}". It is pending approval and will appear in this list once it is approved.', { name: who, n: rating, text: said + more }));
      form.reset();
      ratingText.textContent = t(RATING_TEXT[0]);
    };

    if (looksLikeSpam(form, 'website', startedAt)) {
      done();
      return;
    }

    if (!isConfigured()) {
      // [FIREBASE_CONFIG] pendiente
      setStatus(form, 'info', t('Reviews are not connected yet. This is a preview.'));
      return;
    }

    if (isOffline()) {
      setStatus(form, 'error', t('You are offline. Check your connection and try again.'));
      return;
    }

    if (tooManySends()) {
      setStatus(form, 'error', t('You have already submitted a review recently. Please try again later.'));
      return;
    }

    const clean = {
      name: cleanText(name.value, NAME_MAX),
      rating,
      comment: cleanText(comment.value, COMMENT_MAX, { multiline: true }),
    };

    setBusy(button, true);
    try {
      if (REVIEWS.endpoint) {
        await sendToFunction(clean);
      } else {
        const { db, fs } = await getDb();
        await fs.addDoc(fs.collection(db, COLLECTION), {
          ...clean,
          status: 'pending',
          createdAt: fs.serverTimestamp(),
        });
      }
      logSend();
      done();
    } catch (error) {
      console.error('Review submit:', error);
      const message = error?.status === 429
        ? t('You have already submitted a review recently. Please try again later.')
        : t('Your review could not be submitted. Check your connection and try again.');
      setStatus(form, 'error', message);
    } finally {
      setBusy(button, false);
    }
  });
}

export function initReviews() {
  const ui = {
    list: document.querySelector('[data-reviews-list]'),
    empty: document.querySelector('[data-reviews-empty]'),
    error: document.querySelector('[data-reviews-error]'),
    retry: document.querySelector('[data-reviews-retry]'),
    loading: document.querySelector('[data-reviews-loading]'),
    summary: document.querySelector('[data-reviews-summary]'),
    avg: document.querySelector('[data-reviews-avg]'),
    stars: document.querySelector('[data-reviews-stars]'),
    count: document.querySelector('[data-reviews-count]'),
    hero: document.querySelector('[data-hero-rating]'),
    heroAvg: document.querySelector('[data-hero-avg]'),
    heroStars: document.querySelector('[data-hero-stars]'),
    heroCount: document.querySelector('[data-hero-count]'),
  };
  const form = document.querySelector('[data-review-form]');
  if (!ui.list || !form) return;

  initForm(form);
  ui.retry?.addEventListener('click', () => loadReviews(ui));

  // "Write a review" lleva al formulario y deja el cursor en el primer campo
  document.querySelectorAll('a[href="#review-form"]').forEach((link) => {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      form.scrollIntoView({ block: 'center' });
      form.elements.name.focus({ preventScroll: true });
    });
  });

  // Carga las reseñas cuando el navegador está libre (no compite con la
  // carga inicial) para poder mostrar la calificación en el hero.
  if (!isConfigured()) return;
  const idle = window.requestIdleCallback || ((cb) => setTimeout(cb, 1500));
  idle(() => loadReviews(ui), { timeout: 4000 });
}
