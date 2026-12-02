import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml } from '../src/utils.js';

describe('escapeHtml', () => {
  test('escapa caracteres HTML básicos', () => {
    assert.equal(escapeHtml('<b>Hola & adiós</b>'), '&lt;b&gt;Hola &amp; adiós&lt;/b&gt;');
  });

  test('escapa comillas para que sea seguro dentro de atributos', () => {
    const malicious = 'x" onmouseover="alert(1)';
    const out = escapeHtml(malicious);
    assert.ok(!out.includes('"'));
    assert.equal(out, 'x&quot; onmouseover=&quot;alert(1)');
    assert.equal(escapeHtml("it's"), 'it&#39;s');
  });

  test('tolera valores nulos o no textuales', () => {
    assert.equal(escapeHtml(null), '');
    assert.equal(escapeHtml(undefined), '');
    assert.equal(escapeHtml(42), '42');
  });
});
