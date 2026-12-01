import { state, el } from './state.js';
import { setStatus } from './ui.js';
import { storageSet } from './storage.js';
import { triggerAutoSave, updateEditorTasksBar } from './notes.js';
import { showUndoAiStatus } from './undo.js';
import { isAppOnline } from './ai.js';

// ---------- TRADUCTOR DE IDIOMAS MULTILINGÜE ----------

export const TRANSLATE_LANGUAGES = [
  { code: 'en', label: 'Inglés' },
  { code: 'fr', label: 'Francés' },
  { code: 'pt', label: 'Portugués' },
  { code: 'de', label: 'Alemán' },
  { code: 'it', label: 'Italiano' },
  { code: 'ca', label: 'Catalán' },
  { code: 'zh', label: 'Chino' },
  { code: 'ja', label: 'Japonés' },
  { code: 'ru', label: 'Ruso' },
  { code: 'ar', label: 'Árabe' },
  { code: 'es', label: 'Español' }
];

let currentTranslation = '';
let currentTranslationLang = 'en';
let isTranslating = false;

export function getLanguageLabel(code) {
  const found = TRANSLATE_LANGUAGES.find(lang => lang.code === code);
  return found ? found.label : code;
}

function setResultActionsEnabled(enabled) {
  if (el.translateCopyBtn) el.translateCopyBtn.disabled = !enabled;
  if (el.translateAppendBtn) el.translateAppendBtn.disabled = !enabled;
  if (el.translateReplaceBtn) el.translateReplaceBtn.disabled = !enabled;
}

function setModalStatus(msg, isError = false) {
  if (!el.translateStatus) return;
  el.translateStatus.textContent = msg || '';
  el.translateStatus.classList.toggle('is-error', Boolean(isError));
}

export function openTranslateModal() {
  const text = el.editor ? el.editor.value.trim() : '';

  currentTranslation = '';
  currentTranslationLang = state.targetLang || 'en';

  if (el.translateLangSelect) {
    el.translateLangSelect.value = currentTranslationLang;
  }

  if (!text) {
    if (el.translateResultBody) {
      el.translateResultBody.textContent = 'Escribe o dicta algo en la nota antes de traducirla.';
      el.translateResultBody.classList.add('is-placeholder');
    }
    if (el.translateRunBtn) el.translateRunBtn.disabled = true;
    setModalStatus('Tu editor está vacío. Agrega texto a tu nota para traducirlo.', true);
  } else {
    if (el.translateResultBody) {
      el.translateResultBody.textContent = 'Selecciona el idioma de destino y pulsa «Traducir ahora».';
      el.translateResultBody.classList.add('is-placeholder');
    }
    if (el.translateRunBtn) el.translateRunBtn.disabled = false;
    setModalStatus('');
  }

  setResultActionsEnabled(false);

  if (el.translateOverlay) {
    el.translateOverlay.classList.add('open');
  }
}

export function closeTranslateModal() {
  if (el.translateOverlay) {
    el.translateOverlay.classList.remove('open');
  }
}

export async function executeTranslation() {
  if (isTranslating) return;

  const text = el.editor ? el.editor.value.trim() : '';
  if (!text) {
    setModalStatus('No hay texto en el editor para traducir.', true);
    return;
  }

  const targetLang = (el.translateLangSelect && el.translateLangSelect.value) || state.targetLang || 'en';
  state.targetLang = targetLang;
  currentTranslationLang = targetLang;
  storageSet('targetLang', targetLang);

  if (!isAppOnline()) {
    setModalStatus('Se necesita conexión a internet para traducir notas.', true);
    return;
  }

  isTranslating = true;
  const originalRunHtml = el.translateRunBtn ? el.translateRunBtn.innerHTML : '';
  const originalToolbarHtml = el.translateBtn ? el.translateBtn.innerHTML : '';
  if (el.translateRunBtn) {
    el.translateRunBtn.disabled = true;
    el.translateRunBtn.textContent = 'Traduciendo…';
  }
  if (el.translateBtn) {
    el.translateBtn.disabled = true;
    el.translateBtn.textContent = '🌐 Traduciendo…';
  }
  if (el.translateResultBody) {
    el.translateResultBody.textContent = `Traduciendo al ${getLanguageLabel(targetLang)}…`;
    el.translateResultBody.classList.add('is-placeholder');
  }
  setResultActionsEnabled(false);
  setModalStatus('Traduciendo…');
  setStatus('Traduciendo…');

  const errorToastMsg = 'No se pudo traducir ahora. Intenta de nuevo en unos segundos.';

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45000);

    const response = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'translate',
        text: el.editor.value,
        targetLang
      }),
      signal: controller.signal
    }).finally(() => clearTimeout(timer));

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData.error || `Error del servidor (${response.status})`);
    }

    const data = await response.json();

    if (data.fallback) {
      currentTranslation = '';
      setResultActionsEnabled(false);
      if (el.translateResultBody) {
        el.translateResultBody.textContent = errorToastMsg;
        el.translateResultBody.classList.add('is-placeholder');
      }
      setModalStatus(errorToastMsg, true);
      setStatus(errorToastMsg, true);
      return;
    }

    const result = (data.result || '').trim();
    if (!result) {
      throw new Error(errorToastMsg);
    }

    currentTranslation = result;
    if (el.translateResultBody) {
      el.translateResultBody.textContent = result;
      el.translateResultBody.classList.remove('is-placeholder');
    }
    setResultActionsEnabled(true);
    setModalStatus(`Traducción al ${getLanguageLabel(targetLang)} lista ✓`);
    setStatus(`Traducción al ${getLanguageLabel(targetLang)} lista ✓`);
  } catch (err) {
    console.error('[Translator Error]:', err);
    currentTranslation = '';
    setResultActionsEnabled(false);
    if (el.translateResultBody) {
      el.translateResultBody.textContent = errorToastMsg;
      el.translateResultBody.classList.add('is-placeholder');
    }
    setModalStatus(errorToastMsg, true);
    setStatus(errorToastMsg, true);
  } finally {
    isTranslating = false;
    if (el.translateRunBtn) {
      el.translateRunBtn.disabled = false;
      el.translateRunBtn.innerHTML = originalRunHtml || '🌐 Traducir ahora';
    }
    if (el.translateBtn) {
      el.translateBtn.disabled = false;
      el.translateBtn.innerHTML = originalToolbarHtml || '🌐 Traducir';
    }
  }
}

export function initTranslator() {
  if (el.translateLangSelect && el.translateLangSelect.options.length === 0) {
    TRANSLATE_LANGUAGES.forEach(({ code, label }) => {
      const opt = document.createElement('option');
      opt.value = code;
      opt.textContent = label;
      el.translateLangSelect.appendChild(opt);
    });
  }

  if (el.translateBtn) {
    el.translateBtn.addEventListener('click', openTranslateModal);
  }
  if (el.translateCloseX) {
    el.translateCloseX.addEventListener('click', closeTranslateModal);
  }
  if (el.translateCloseBtn) {
    el.translateCloseBtn.addEventListener('click', closeTranslateModal);
  }
  if (el.translateOverlay) {
    el.translateOverlay.addEventListener('click', (e) => {
      if (e.target === el.translateOverlay) closeTranslateModal();
    });
  }
  if (el.translateLangSelect) {
    el.translateLangSelect.addEventListener('change', () => {
      state.targetLang = el.translateLangSelect.value;
      storageSet('targetLang', state.targetLang);
    });
  }
  if (el.translateRunBtn) {
    el.translateRunBtn.addEventListener('click', executeTranslation);
  }

  if (el.translateCopyBtn) {
    el.translateCopyBtn.addEventListener('click', async () => {
      if (!currentTranslation) return;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(currentTranslation);
        } else {
          const ta = document.createElement('textarea');
          ta.value = currentTranslation;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          document.body.removeChild(ta);
        }
        setModalStatus('Traducción copiada al portapapeles ✓');
        setStatus('Traducción copiada al portapapeles ✓');
      } catch {
        setModalStatus('No se pudo copiar automáticamente.', true);
      }
    });
  }

  if (el.translateAppendBtn) {
    el.translateAppendBtn.addEventListener('click', () => {
      if (!currentTranslation) return;
      const prevText = el.editor.value;
      const langLabel = getLanguageLabel(currentTranslationLang);
      const separator = prevText.trim() ? `\n\n--- Traducción (${langLabel}) ---\n` : '';
      el.editor.value = prevText.trimEnd() + separator + currentTranslation;
      updateEditorTasksBar();
      triggerAutoSave();
      closeTranslateModal();
      el.editor.focus();
      showUndoAiStatus(`Traducción al ${langLabel} agregada al final (bilingüe) ✓`, prevText);
    });
  }

  if (el.translateReplaceBtn) {
    el.translateReplaceBtn.addEventListener('click', () => {
      if (!currentTranslation) return;
      const prevText = el.editor.value;
      const langLabel = getLanguageLabel(currentTranslationLang);
      el.editor.value = currentTranslation;
      updateEditorTasksBar();
      triggerAutoSave();
      closeTranslateModal();
      el.editor.focus();
      showUndoAiStatus(`Nota reemplazada con la traducción al ${langLabel} ✓`, prevText);
    });
  }
}
