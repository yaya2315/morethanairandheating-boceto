// Pruebas de js/modules/sanitize.js. Correr con:  node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanText, safeStorageUrl, safeHttpsUrl } from '../js/modules/sanitize.js';

const ch = (code) => String.fromCharCode(code);

test('cleanText quita caracteres invisibles y de dirección de texto', () => {
  const sneaky = `Jo${ch(0x200b)}hn${ch(0x202e)} Doe${ch(0)}${ch(0x7)}`;
  assert.equal(cleanText(sneaky, 60), 'John Doe');
});

test('cleanText junta espacios y recorta al máximo', () => {
  assert.equal(cleanText('  a   b \n\n c  ', 60), 'a b c');
  assert.equal(cleanText('x'.repeat(100), 10), 'x'.repeat(10));
});

test('cleanText multilínea conserva saltos (máximo dos seguidos)', () => {
  assert.equal(cleanText('uno\r\n\r\n\r\n\r\ndos   tres', 100, { multiline: true }), 'uno\n\ndos tres');
});

test('cleanText no ejecuta ni interpreta HTML: lo deja como texto', () => {
  assert.equal(cleanText('<img src=x onerror=alert(1)>', 100), '<img src=x onerror=alert(1)>');
});

test('cleanText tolera null, undefined y números', () => {
  assert.equal(cleanText(null, 10), '');
  assert.equal(cleanText(undefined, 10), '');
  assert.equal(cleanText(12345, 3), '123');
});

test('safeStorageUrl solo acepta https de nuestro Storage', () => {
  const ok = 'https://firebasestorage.googleapis.com/v0/b/x/o/a.webp?alt=media';
  assert.equal(safeStorageUrl(ok), ok);
  assert.equal(safeStorageUrl('http://firebasestorage.googleapis.com/a'), '');
  assert.equal(safeStorageUrl('https://evil.example/firebasestorage.googleapis.com/a'), '');
  assert.equal(safeStorageUrl('https://firebasestorage.googleapis.com.evil.example/a'), '');
  assert.equal(safeStorageUrl('https://user:pw@firebasestorage.googleapis.com/a'), '');
  assert.equal(safeStorageUrl('javascript:alert(1)'), '');
  assert.equal(safeStorageUrl('data:text/html,<script>1</script>'), '');
  assert.equal(safeStorageUrl(''), '');
  assert.equal(safeStorageUrl(undefined), '');
});

test('safeHttpsUrl respeta la lista de servidores', () => {
  assert.equal(safeHttpsUrl('https://a.com/x', ['a.com']), 'https://a.com/x');
  assert.equal(safeHttpsUrl('https://b.com/x', ['a.com']), '');
});
