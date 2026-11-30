/* Panel → Miembros (solo el dueño): agregar y quitar administradores.
   - Persona sin cuenta: se le crea con una segunda instancia de Firebase (así
     la sesión del dueño no se cierra), con una contraseña al azar que nadie
     conoce, y se le manda el correo para que elija la suya.
   - Persona con cuenta: se le da permiso con su UID.
   El permiso es el documento admins/{uid}; las reglas solo dejan escribirlo al dueño. */
import { ADMIN, FIREBASE_CONFIG } from '../config.js';
import { sdk } from '../modules/firebase.js';
import { say, setBusy, el, button, formatDate, confirmAction, friendlyError } from './ui.js';

const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UID_OK = /^[A-Za-z0-9]{20,128}$/;

function randomPassword() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return `${btoa(String.fromCharCode(...bytes))}aA1!`;
}

export function initMembersAdmin({ db, fs, auth, a, user }) {
  const form = document.querySelector('[data-member-form]');
  const status = document.querySelector('[data-member-status]');
  const list = document.querySelector('[data-members-list]');
  const panelUrl = `${location.origin}${location.pathname}`;
  let members = [];
  let creator = null;

  /** Auth de una segunda app: crear la cuenta ahí no cambia la sesión del dueño. */
  async function creatorAuth() {
    if (!creator) {
      const appSdk = await sdk('firebase-app');
      const second = appSdk.initializeApp(FIREBASE_CONFIG, 'member-creator');
      creator = a.getAuth(second);
    }
    return creator;
  }

  function row({ title, meta, removable, onRemove }) {
    const li = el('li', 'admin-item admin-item--row');
    const text = el('div');
    text.append(el('p', 'admin-item__title', title), el('p', 'admin-item__meta', meta));
    li.append(text);
    if (removable) {
      const del = button('Quitar acceso', 'btn btn--secondary admin-btn--sm admin-btn--quiet-danger');
      del.addEventListener('click', onRemove);
      li.append(del);
    }
    return li;
  }

  function render() {
    const fixed = [
      row({ title: `${user.email} (tú)`, meta: 'Dueño. No se puede quitar.' }),
      row({ title: 'Desarrollador (Black Hole Code)', meta: 'Fijo en las reglas de seguridad. Para quitarlo se editan las reglas en Firebase.' }),
    ];
    const rest = members.map((m) => row({
      title: m.email || m.id,
      meta: m.addedAt ? `Miembro desde el ${formatDate(m.addedAt)}` : 'Miembro',
      removable: true,
      onRemove: () => remove(m),
    }));
    list.replaceChildren(...fixed, ...rest);
  }

  async function remove(member) {
    const ok = await confirmAction({
      title: `¿Quitarle el acceso a ${member.email}?`,
      text: 'Ya no podrá entrar al panel. Su cuenta queda creada, pero sin permisos; si lo vuelves a agregar, usa su UID.',
      ok: 'Quitar acceso',
    });
    if (!ok) return;
    try {
      await fs.deleteDoc(fs.doc(db, 'admins', member.id));
      members = members.filter((m) => m !== member);
      say(status, `${member.email} ya no tiene acceso. UID para volver a agregarlo: ${member.id}`, 'success');
      render();
    } catch (error) {
      say(status, friendlyError(error), 'error');
    }
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const email = form.elements.email.value.trim().toLowerCase();
    const uid = form.elements.uid.value.trim();
    const emailError = document.getElementById('member-email-error');
    if (!EMAIL_OK.test(email)) {
      form.elements.email.setAttribute('aria-invalid', 'true');
      emailError.textContent = 'Escribe el correo de la persona.';
      form.elements.email.focus();
      return;
    }
    if (uid && !UID_OK.test(uid)) {
      say(status, 'Ese UID no se ve bien. Cópialo completo desde Authentication → Usuarios.', 'error');
      form.elements.uid.focus();
      return;
    }
    if (uid === ADMIN.ownerUid || uid === ADMIN.developerUid || members.some((m) => m.id === uid || m.email === email)) {
      say(status, 'Esa persona ya tiene acceso.', 'info');
      return;
    }
    form.elements.email.removeAttribute('aria-invalid');
    emailError.textContent = '';
    const submit = form.querySelector('[type="submit"]');
    setBusy(submit, true);
    say(status, 'Agregando…');
    try {
      let newUid = uid;
      if (!newUid) {
        const second = await creatorAuth();
        const cred = await a.createUserWithEmailAndPassword(second, email, randomPassword());
        newUid = cred.user.uid;
        await a.signOut(second);
      }
      await fs.setDoc(fs.doc(db, 'admins', newUid), { email, addedAt: fs.serverTimestamp() });
      let mailNote = '';
      if (!uid) {
        auth.languageCode = 'es';
        await a.sendPasswordResetEmail(auth, email, { url: panelUrl });
        mailNote = ' Le llegó un correo para elegir su contraseña (puede caer en spam).';
      }
      members.push({ id: newUid, email, addedAt: null });
      form.reset();
      say(status, `${email} ya es miembro del panel.${mailNote}`, 'success');
      render();
    } catch (error) {
      console.error('Agregar miembro:', error);
      say(status, friendlyError(error), 'error');
    } finally {
      setBusy(submit, false);
    }
  });

  async function load() {
    try {
      const snap = await fs.getDocs(fs.collection(db, 'admins'));
      members = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
      render();
    } catch (error) {
      say(status, `No se pudo cargar la lista. ${friendlyError(error)}`, 'error');
    }
  }

  load();
}
