import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml, sanitizeHexColor } from '../src/utils.js';

describe('Utilidades de escape y sanitización (src/utils.js)', () => {
  test('escapeHtml escapa &, <, >, comillas dobles y comillas simples sin usar el DOM', () => {
    assert.equal(
      escapeHtml(`<script>alert("xss" & 'test')</script>`),
      '&lt;script&gt;alert(&quot;xss&quot; &amp; &#39;test&#39;)&lt;/script&gt;'
    );
    assert.equal(
      escapeHtml(`Carpeta "Trabajo" & 'Notas' <2026>`),
      'Carpeta &quot;Trabajo&quot; &amp; &#39;Notas&#39; &lt;2026&gt;'
    );
    assert.equal(escapeHtml(null), '');
    assert.equal(escapeHtml(undefined), '');
    assert.equal(escapeHtml(123), '123');
  });

  test('sanitizeHexColor acepta únicamente colores hex de 3 o 6 dígitos', () => {
    assert.equal(sanitizeHexColor('#abc'), '#abc');
    assert.equal(sanitizeHexColor('#2F6B63'), '#2F6B63');
    assert.equal(sanitizeHexColor('  #f0a  '), '#f0a');
    assert.equal(sanitizeHexColor('red'), null);
    assert.equal(sanitizeHexColor('#1234'), null);
    assert.equal(sanitizeHexColor('#aabbcc;background:url(x)'), null);
    assert.equal(sanitizeHexColor(''), null);
    assert.equal(sanitizeHexColor(null), null);
  });
});
