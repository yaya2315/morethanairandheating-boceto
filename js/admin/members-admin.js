/* Panel → Miembros (solo el dueño): agregar y quitar administradores.
   - Persona sin cuenta: se le crea con una segunda instancia de Firebase (así
     la sesión del dueño no se cierra), con una contraseña al azar que nadie
     conoce, y se le manda el correo para que elija la suya.
   - Persona con cuenta: se le da permiso con su UID.
   El permiso es el documento admins/{uid}; las reglas solo dejan escribirlo al dueño. */
import { ADMIN, FIREBASE_CONFIG } from '../config.js';
import { sdk } from '../modules/firebase.js';
import { say, setBusy, el, button, formatDate, confirmAction, friendlyError, skeleton, loaded } from './ui.js';
import { L, lang } from './lang.js';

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
      const del = button(L('Quitar acceso', 'Remove access'), 'btn btn--secondary admin-btn--sm admin-btn--quiet-danger');
      del.addEventListener('click', onRemove);
      li.append(del);
    }
    return li;
  }

  function render() {
    const fixed = [
      row({ title: L(`${user.email} (tú)`, `${user.email} (you)`), meta: L('Dueño. No se puede quitar.', 'Owner. Cannot be removed.') }),
      row({ title: L('Desarrollador (Black Hole Code)', 'Developer (Black Hole Code)'), meta: L('Fijo en las reglas de seguridad. Para quitarlo se editan las reglas en Firebase.', 'Set in the security rules. To remove it, the rules are edited in Firebase.') }),
    ];
    const rest = members.map((m) => row({
      title: m.email || m.id,
      meta: m.addedAt ? L(`Miembro desde el ${formatDate(m.addedAt)}`, `Member since ${formatDate(m.addedAt)}`) : L('Miembro', 'Member'),
      removable: true,
      onRemove: () => remove(m),
    }));
    list.replaceChildren(...fixed, ...rest);
  }

  async function remove(member) {
    const ok = await confirmAction({
      title: L(`¿Quitarle el acceso a ${member.email}?`, `Remove access for ${member.email}?`),
      text: L('Ya no podrá entrar al panel. Su cuenta queda creada, pero sin permisos; si lo vuelves a agregar, usa su UID.', 'They will no longer be able to sign in to the panel. Their account stays, but without access; if you add them again, use their UID.'),
      ok: L('Quitar acceso', 'Remove access'),
    });
    if (!ok) return;
    try {
      await fs.deleteDoc(fs.doc(db, 'admins', member.id));
      members = members.filter((m) => m !== member);
      say(status, L(`${member.email} ya no tiene acceso. UID para volver a agregarlo: ${member.id}`, `${member.email} no longer has access. UID to add them again: ${member.id}`), 'success');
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
      emailError.textContent = L('Escribe el correo de la persona.', 'Enter their email.');
      form.elements.email.focus();
      return;
    }
    if (uid && !UID_OK.test(uid)) {
      say(status, L('Ese UID no se ve bien. Cópialo completo desde Authentication → Usuarios.', 'That UID does not look right. Copy it in full from Authentication → Users.'), 'error');
      form.elements.uid.focus();
      return;
    }
    if (uid === ADMIN.ownerUid || uid === ADMIN.developerUid || members.some((m) => m.id === uid || m.email === email)) {
      say(status, L('Esa persona ya tiene acceso.', 'That person already has access.'), 'info');
      return;
    }
    form.elements.email.removeAttribute('aria-invalid');
    emailError.textContent = '';
    const submit = form.querySelector('[type="submit"]');
    setBusy(submit, true);
    say(status, L('Agregando…', 'Adding…'));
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
        auth.languageCode = lang;
        await a.sendPasswordResetEmail(auth, email, { url: panelUrl });
        mailNote = L(' Le llegó un correo para elegir su contraseña (puede caer en spam).', ' They received an email to choose their password (it may land in spam).');
      }
      members.push({ id: newUid, email, addedAt: null });
      form.reset();
      say(status, L(`${email} ya es miembro del panel.${mailNote}`, `${email} is now a panel member.${mailNote}`), 'success');
      render();
    } catch (error) {
      console.error('Agregar miembro:', error);
      say(status, friendlyError(error), 'error');
    } finally {
      setBusy(submit, false);
    }
  });

  async function load() {
    skeleton(list, { count: 2, kind: 'row' });
    try {
      const snap = await fs.getDocs(fs.collection(db, 'admins'));
      members = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
      render();
      loaded(list);
    } catch (error) {
      loaded(list);
      say(status, L(`No se pudo cargar la lista. ${friendlyError(error)}`, `The list could not be loaded. ${friendlyError(error)}`), 'error');
    }
  }

  load();
}
