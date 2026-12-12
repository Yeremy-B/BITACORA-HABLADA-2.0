import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { splitTextForSpeech } from '../src/utils.js';

describe('Fragmentación de texto para lectura por voz (splitTextForSpeech)', () => {
  test('mantiene textos cortos en un solo fragmento con offset 0', () => {
    const text = 'Nota breve de prueba para escuchar.';
    const chunks = splitTextForSpeech(text, 180);
    assert.equal(chunks.length, 1);
    assert.equal(chunks[0].text, text);
    assert.equal(chunks[0].offset, 0);
  });

  test('divide textos largos respetando párrafos, oraciones y límite máximo con offsets exactos', () => {
    const text = [
      'Primera oración del primer párrafo con suficiente contenido para revisar el corte limpio. Segunda oración que completa la idea principal del texto.',
      '',
      'Segundo párrafo bastante más extenso para comprobar que incluso cuando supera el límite de caracteres, la división se hace respetando las pausas naturales del español, sin cortar palabras a la mitad ni perder el sincronizado.'
    ].join('\n');

    const chunks = splitTextForSpeech(text, 120);
    assert.ok(chunks.length >= 3, `Esperaba al menos 3 fragmentos, obtuvo ${chunks.length}`);

    for(const chunk of chunks){
      assert.ok(chunk.text.length <= 120, `Fragmento excede 120 chars: ${chunk.text.length}`);
      assert.equal(
        text.slice(chunk.offset, chunk.offset + chunk.text.length),
        chunk.text,
        'El offset debe coincidir exactamente con el texto original'
      );
    }
  });

  test('no corta dentro de URLs, horas ni miles al buscar finales de oración', () => {
    const text = 'Reunión a las 10:30 en www.duoc.cl por $3.500 con todo el equipo presente. Luego revisamos las tareas pendientes de la semana.';
    const chunks = splitTextForSpeech(text, 80);

    assert.equal(chunks.length, 2);
    assert.equal(chunks[0].text, 'Reunión a las 10:30 en www.duoc.cl por $3.500 con todo el equipo presente.');
    assert.equal(chunks[1].text, 'Luego revisamos las tareas pendientes de la semana.');
    assert.equal(text.slice(chunks[1].offset, chunks[1].offset + chunks[1].text.length), chunks[1].text);
  });

  test('omite separadores de pura puntuación y maneja tokens largos sin bucle infinito', () => {
    const text = 'Inicio de nota.\n\n---\n\n' + 'a'.repeat(95) + ' final.';
    const chunks = splitTextForSpeech(text, 40);

    assert.ok(chunks.length >= 4);
    assert.ok(chunks.every(c => c.text !== '---'));
    for(const chunk of chunks){
      assert.ok(chunk.text.length <= 40);
      assert.equal(text.slice(chunk.offset, chunk.offset + chunk.text.length), chunk.text);
    }
  });
});
