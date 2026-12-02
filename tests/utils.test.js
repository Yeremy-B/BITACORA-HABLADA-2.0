import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml, sanitizeTimestamp, sanitizeTags } from '../src/utils.js';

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

describe('sanitizeTimestamp', () => {
  const FALLBACK = 123;
  test('acepta números y fechas válidas', () => {
    assert.equal(sanitizeTimestamp(1700000000000, FALLBACK), 1700000000000);
    assert.equal(sanitizeTimestamp('1700000000000', FALLBACK), 1700000000000);
    assert.equal(sanitizeTimestamp('2024-05-01T10:00:00Z', FALLBACK), Date.parse('2024-05-01T10:00:00Z'));
  });
  test('rechaza valores inválidos o fuera de rango', () => {
    for (const v of [undefined, null, '', 'ayer', {}, [], NaN, Infinity, -5, 0, Date.now() + 10 * 86400000]) {
      assert.equal(sanitizeTimestamp(v, FALLBACK), FALLBACK, `valor: ${String(v)}`);
    }
  });
});

describe('sanitizeTags', () => {
  test('deja solo textos, sin vacíos ni repetidos', () => {
    assert.deepEqual(sanitizeTags([' Trabajo ', 'trabajo', '', 3, null, { a: 1 }, 'casa']), ['Trabajo', 'casa']);
  });
  test('devuelve [] si no es un arreglo y limita a 10', () => {
    assert.deepEqual(sanitizeTags('hola'), []);
    assert.equal(sanitizeTags(Array.from({ length: 20 }, (_, i) => `t${i}`)).length, 10);
  });
});
