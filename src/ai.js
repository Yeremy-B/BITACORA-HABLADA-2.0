import { el } from './state.js';
import { setStatus } from './ui.js';
import { triggerAutoSave } from './notes.js';
import { showUndoAiStatus } from './undo.js';

// ---------- ASISTENTE INVISIBLE DE PRODUCTIVIDAD (IA) ----------
export let currentAiResult = '';
export let currentAiAction = '';

export function isAppOnline(){
  return typeof navigator !== 'undefined' ? navigator.onLine : true;
}

export function updateAIOnlineStatus(){
  const online = isAppOnline();
  if(el.aiStatusDot){
    el.aiStatusDot.className = 'ai-status-dot ' + (online ? 'online' : 'offline');
  }
  if(el.aiConnectionBadge){
    el.aiConnectionBadge.className = 'ai-badge' + (online ? '' : ' offline');
    el.aiConnectionBadge.textContent = online ? 'En línea' : 'Sin conexión';
  }
  if(el.aiOfflineNotice){
    el.aiOfflineNotice.style.display = online ? 'none' : 'block';
  }
  if(el.aiMenuItems){
    el.aiMenuItems.querySelectorAll('.ai-menu-item').forEach(btn => {
      btn.disabled = !online;
    });
  }
  if(el.aiMenuBtn){
    el.aiMenuBtn.setAttribute('title', online
      ? 'Asistente de productividad IA (en línea)'
      : 'Asistente de productividad IA (requiere conexión a internet)');
  }
}

export function toggleAiMenu(){
  if(!el.aiMenu) return;
  const isOpen = el.aiMenu.classList.contains('open');
  if(isOpen){
    closeAiMenu();
  } else {
    updateAIOnlineStatus();
    el.aiMenu.classList.add('open');
    document.addEventListener('click', handleOutsideAiClick);
  }
}

export function closeAiMenu(){
  if(!el.aiMenu) return;
  el.aiMenu.classList.remove('open');
  document.removeEventListener('click', handleOutsideAiClick);
}

export function handleOutsideAiClick(e){
  if(el.aiDropdown && !el.aiDropdown.contains(e.target)){
    closeAiMenu();
  }
}

export function openAiResultModal(title, bodyText, action){
  currentAiResult = bodyText;
  currentAiAction = action;
  if(el.aiResultTitle) el.aiResultTitle.textContent = title;
  if(el.aiResultBody) el.aiResultBody.textContent = bodyText;
  if(el.aiResultOverlay) el.aiResultOverlay.classList.add('open');
}

export function closeAiResultModal(){
  if(el.aiResultOverlay) el.aiResultOverlay.classList.remove('open');
}

export function generateSmartInstantTitle(text){
  const clean = (text || '').trim();
  if(!clean) return '';
  const firstLine = clean.split('\n').map(l => l.trim()).find(l => l.length > 0) || clean;
  if(/^#+\s+/.test(firstLine)){
    return firstLine.replace(/^#+\s+/, '').split(/\s+/).slice(0, 6).join(' ').trim();
  }
  let processed = clean;
  let prevText;
  do {
    prevText = processed;
    processed = processed.replace(/^(?:hola|bueno|mira|oye|por favor|acabo de|quería anotar que|quiero anotar que|estaba pensando que|recordar que|recordatorio:|nota:|anotar que|acordarse de|tengo que|tenemos que|hay que|hoy día|hoy|ayer|mañana|fuimos a|vamos a|se debe|estuvimos|estuve)\s+/i, '').trim();
  } while (processed !== prevText);
  const sentences = processed.split(/[.!?\n]+/).map(s => s.trim()).filter(Boolean);
  const firstSentence = sentences[0] || processed;
  const rawWords = firstSentence.split(/\s+/).filter(Boolean);

  let candidate;
  if(rawWords.length <= 6){
    candidate = rawWords.join(' ');
  } else {
    const filtered = rawWords.filter((w, i) => {
      const lower = w.toLowerCase();
      if(i === 0 && ['un', 'una', 'unos', 'unas', 'el', 'la', 'los', 'las', 'de', 'para', 'en'].includes(lower)) return false;
      return true;
    });
    candidate = filtered.slice(0, 6).join(' ');
  }

  if(candidate.length > 0){
    candidate = candidate.charAt(0).toUpperCase() + candidate.slice(1);
  }
  candidate = candidate.replace(/\s+(?:y|e|o|u|de|para|con|en|a|del|al|el|la|los|las|un|una)$/i, '').trim();
  return candidate.replace(/[.,:;!?]+$/, '').trim();
}

export async function executeAiAction(action){
  closeAiMenu();

  const text = el.editor.value.trim();
  if(!text){
    setStatus('Escribe o dicta algo en la nota antes de usar el asistente.', true);
    return;
  }

  const prevEditorText = el.editor.value;
  const prevTitle = el.noteTitleInput ? el.noteTitleInput.value : '';

  // Modo Híbrido: En sugerencia de título, aplicar título conceptual instantáneo de inmediato
  let instantTitle = '';
  if(action === 'suggest_title' || action === 'title_and_tags'){
    instantTitle = generateSmartInstantTitle(text);
    if(instantTitle && el.noteTitleInput){
      el.noteTitleInput.value = instantTitle;
      triggerAutoSave();
      setStatus(`Título generado al instante: "${instantTitle}" ✨`);
    }
  }

  const originalBtnHtml = el.aiMenuBtn ? el.aiMenuBtn.innerHTML : '';
  if(el.aiMenuBtn){
    el.aiMenuBtn.classList.add('loading');
    el.aiMenuBtn.innerHTML = '✨ Optimizando…';
  }

  if(!isAppOnline()){
    if(instantTitle){
      showUndoAiStatus(`Título generado localmente: "${instantTitle}" ✓`, prevEditorText, prevTitle);
    } else {
      setStatus('Esta acción requiere conexión para optimización en la nube.', true);
    }
    if(el.aiMenuBtn){
      el.aiMenuBtn.classList.remove('loading');
      el.aiMenuBtn.innerHTML = originalBtnHtml;
    }
    return;
  }

  try {
    const controller = new AbortController();
    let timeoutMs = 18000;
    if(action === 'suggest_title' || action === 'title_and_tags'){
      timeoutMs = 4500;
    } else if(action === 'summarize'){
      timeoutMs = 35000;
    }
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    const response = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, text: el.editor.value }),
      signal: controller.signal
    }).finally(() => clearTimeout(timer));

    if(!response.ok){
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData.error || `Error del servidor (${response.status})`);
    }

    const data = await response.json();

    if(action === 'format_dictation'){
      const result = data.result || '';
      if(result){
        el.editor.value = result;
        triggerAutoSave();
        if(data.fallback){
          showUndoAiStatus('Dictado puntuado y pulido ✓', prevEditorText);
        } else {
          showUndoAiStatus('Dictado pulido con IA ✓', prevEditorText);
        }
      } else {
        setStatus('No se generaron cambios en el texto.');
      }
    } else if(action === 'suggest_title' || action === 'title_and_tags'){
      let appliedTitle = data.title || data.result || '';
      if(appliedTitle){
        appliedTitle = appliedTitle.replace(/^["'#\s]+|["'\s]+$/g, '').trim();
        if(el.noteTitleInput){
          el.noteTitleInput.value = appliedTitle;
        }
        triggerAutoSave();
        if(data.fallback){
          showUndoAiStatus(`Título generado: "${appliedTitle}" ✓`, prevEditorText, prevTitle);
        } else {
          showUndoAiStatus(`Título optimizado con IA: "${appliedTitle}" ✓`, prevEditorText, prevTitle);
        }
      } else if(instantTitle){
        showUndoAiStatus(`Título generado: "${instantTitle}" ✓`, prevEditorText, prevTitle);
      } else {
        setStatus('No se pudo sugerir un título.');
      }
    } else if(action === 'summarize'){
      openAiResultModal('📝 Resumen de ideas clave', data.result || '', 'summarize');
      if(data.fallback){
        setStatus('IA no disponible: se aplicó una versión simplificada local.');
      } else {
        setStatus('Resumen generado.');
      }
    } else if (action === 'extract_tasks') {
      const result = (data.result || '').trim();
      if (!result) {
        setStatus(data.fallback
          ? 'IA no disponible: no se detectaron tareas con la versión local.'
          : 'No se detectaron tareas pendientes en esta nota.');
      } else {
        openAiResultModal('✅ Tareas pendientes detectadas', result, 'extract_tasks');
        setStatus(data.fallback
          ? 'IA no disponible: se aplicó una versión simplificada local.'
          : 'Tareas extraídas.');
      }
    }
  } catch(err){
    console.error('[AI Action Error]:', err);
    setStatus(err.message || 'No se pudo conectar con el servicio de IA.', true);
  } finally {
    if(el.aiMenuBtn){
      el.aiMenuBtn.classList.remove('loading');
      el.aiMenuBtn.innerHTML = originalBtnHtml;
      updateAIOnlineStatus();
    }
  }
}
