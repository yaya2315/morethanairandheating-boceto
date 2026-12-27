/* Panel → Reseñas: aprobar, rechazar o borrar */
import { say, el, button, formatDate, confirmAction, friendlyError, skeleton, loaded } from './ui.js';
import { L } from './lang.js';

const EMPTY = {
  pending: L('No hay reseñas pendientes. Cuando un cliente mande una, aparece aquí.', 'There are no pending reviews. When a customer sends one, it appears here.'),
  approved: L('Todavía no hay reseñas aprobadas.', 'There are no approved reviews yet.'),
  rejected: L('No hay reseñas rechazadas.', 'There are no rejected reviews.'),
};

export function initReviewsAdmin({ db, fs }) {
  const list = document.querySelector('[data-reviews-list]');
  const empty = document.querySelector('[data-reviews-empty]');
  const status = document.querySelector('[data-reviews-status]');
  const badge = document.querySelector('[data-pending-count]');
  const chips = [...document.querySelectorAll('[data-filter]')];
  let reviews = [];
  let filter = 'pending';

  function stars(rating) {
    if (!Number.isInteger(rating)) return el('span', 'admin-item__meta', L('Sin estrellas', 'No stars'));
    const wrap = el('span', 'admin-stars');
    wrap.setAttribute('role', 'img');
    wrap.setAttribute('aria-label', L(`${rating} de 5 estrellas`, `${rating} out of 5 stars`));
    wrap.textContent = '★'.repeat(rating) + '☆'.repeat(5 - rating);
    return wrap;
  }

  async function setStatus(review, next, trigger) {
    trigger.disabled = true;
    try {
      await fs.updateDoc(fs.doc(db, 'reviews', review.id), { status: next });
      review.status = next;
      say(status, next === 'approved' ? L(`Aprobada. La reseña de ${review.name} ya sale en el sitio.`, `Approved. ${review.name}’s review now appears on the site.`) : L(`La reseña de ${review.name} quedó como ${next === 'rejected' ? 'rechazada' : 'pendiente'}.`, `${review.name}’s review is now ${next === 'rejected' ? 'rejected' : 'pending'}.`), 'success');
      render();
    } catch (error) {
      say(status, friendlyError(error), 'error');
      trigger.disabled = false;
    }
  }

  async function remove(review) {
    const ok = await confirmAction({
      title: L('¿Borrar esta reseña?', 'Delete this review?'),
      text: L(`Se borra para siempre la reseña de ${review.name}. No se puede deshacer.`, `${review.name}’s review will be deleted permanently. This cannot be undone.`),
      ok: L('Borrar reseña', 'Delete review'),
    });
    if (!ok) return;
    try {
      await fs.deleteDoc(fs.doc(db, 'reviews', review.id));
      reviews = reviews.filter((r) => r !== review);
      say(status, L(`Se borró la reseña de ${review.name}.`, `${review.name}’s review was deleted.`), 'success');
      render();
    } catch (error) {
      say(status, friendlyError(error), 'error');
    }
  }

  function card(review) {
    const li = el('li', 'admin-item');
    const head = el('div', 'admin-item__head');
    const fromFacebook = review.source === 'facebook';
    head.append(el('p', 'admin-item__title', review.name || L('Usuario de Facebook', 'Facebook user')), stars(review.rating));
    if (fromFacebook) {
      head.append(el('p', 'admin-item__meta', review.recommended === false ? L('De Facebook · no recomienda', 'From Facebook · does not recommend') : L('De Facebook · recomienda', 'From Facebook · recommends')));
    }
    const date = formatDate(review.createdAt);
    if (date) head.append(el('p', 'admin-item__meta', date));

    const text = el('p', 'admin-item__text', review.comment);
    const actions = el('div', 'admin-item__actions');

    if (review.status !== 'approved') {
      const approve = button(L('Aprobar', 'Approve'), 'btn btn--dark admin-btn--sm');
      approve.addEventListener('click', () => setStatus(review, 'approved', approve));
      actions.append(approve);
    }
    if (review.status !== 'rejected') {
      const reject = button(review.status === 'approved' ? L('Quitar del sitio', 'Remove from site') : L('Rechazar', 'Reject'));
      reject.addEventListener('click', () => setStatus(review, 'rejected', reject));
      actions.append(reject);
    }
    if (review.status === 'rejected') {
      const back = button(L('Volver a pendiente', 'Back to pending'));
      back.addEventListener('click', () => setStatus(review, 'pending', back));
      actions.append(back);
    }
    // Las de Facebook no se borran: volverían en la siguiente sincronización. Para que no
    // salgan en el sitio se usa "Quitar del sitio" (el estado se respeta siempre).
    if (!fromFacebook) {
      const del = button(L('Borrar', 'Delete'), 'btn btn--secondary admin-btn--sm admin-btn--quiet-danger');
      del.addEventListener('click', () => remove(review));
      actions.append(del);
    }

    li.append(head, text, actions);
    return li;
  }

  function render() {
    const counts = { pending: 0, approved: 0, rejected: 0 };
    reviews.forEach((r) => { counts[r.status] = (counts[r.status] || 0) + 1; });
    Object.entries(counts).forEach(([key, n]) => {
      document.querySelector(`[data-filter-count="${key}"]`).textContent = String(n);
    });
    badge.textContent = String(counts.pending);
    badge.hidden = counts.pending === 0;
    badge.setAttribute('aria-label', L(`${counts.pending} pendientes`, `${counts.pending} pending`));

    chips.forEach((chip) => chip.setAttribute('aria-pressed', String(chip.dataset.filter === filter)));
    const shown = reviews.filter((r) => r.status === filter);
    list.replaceChildren(...shown.map(card));
    empty.textContent = EMPTY[filter];
    empty.hidden = shown.length > 0;
  }

  async function load() {
    say(status, '');
    skeleton(list, { count: 3, kind: 'row' });
    try {
      const snap = await fs.getDocs(fs.query(fs.collection(db, 'reviews'), fs.orderBy('createdAt', 'desc')));
      reviews = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
      render();
      loaded(list);
    } catch (error) {
      loaded(list);
      console.error('Reseñas:', error);
      say(status, L(`No se pudieron cargar las reseñas. ${friendlyError(error)}`, `The reviews could not be loaded. ${friendlyError(error)}`), 'error');
    }
  }

  chips.forEach((chip) => chip.addEventListener('click', () => {
    filter = chip.dataset.filter;
    render();
  }));
  document.querySelector('[data-reviews-reload]').addEventListener('click', load);
  load();
}
