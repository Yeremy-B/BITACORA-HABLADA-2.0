/**
 * Funciones de fallback local cuando la API de IA no está disponible o no devuelve texto.
 * Permite que Bitácora Hablada funcione offline y de manera resiliente.
 */

export function fallbackFormatDictation(text) {
  let formatted = (text || '').trim();
  if (!formatted) return '';

  // Proteger URLs y correos electrónicos para no alterar sus puntos ni signos
  const protectedTokens = [];
  const urlOrEmailRegex = /\b(?:https?:\/\/[^\s,;"'()<>]+|www\.[^\s,;"'()<>]+|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}|[a-zA-Z0-9-]+\.(?:com|org|net|edu|gov|io|dev|app|ai|cl|es|mx|ar|co|pe|br|uk|de|fr|it|pt|ca|us|info|biz|me|tv)(?:\/[^\s,;"'()<>]*)?)/gi;

  formatted = formatted.replace(urlOrEmailRegex, (match) => {
    const trailingMatch = match.match(/[.,;:!?]+$/);
    const trailing = trailingMatch ? trailingMatch[0] : '';
    const core = trailing ? match.slice(0, -trailing.length) : match;
    const idx = protectedTokens.push(core) - 1;
    return `__URLTOKEN${idx}__${trailing}`;
  });

  // Limpiar espacios sobrantes antes de puntuación y agregar espacio solo si sigue una letra
  formatted = formatted
    .replace(/\s+([,;:?.!])/g, '$1')
    .replace(/([,;:?.!])([\p{L}¡¿])/gu, '$1 $2')
    .replace(/([.!?]\s+|^)([a-záéíóúñ])/gu, (_, p1, p2) => p1 + p2.toUpperCase())
    .replace(/\s+/g, ' ')
    .trim();

  // Restaurar URLs y correos intactos
  formatted = formatted.replace(/__URLTOKEN(\d+)__/g, (_, i) => protectedTokens[Number(i)]);

  if (formatted && !/[.!?]$/.test(formatted)) formatted += '.';
  return formatted;
}

export function fallbackSuggestTitle(text) {
  const clean = (text || '').trim();
  if (!clean) return '';

  const firstLineRaw = clean.split('\n').map(l => l.trim()).find(l => l.length > 0) || clean;
  const isHeader = /^#+\s+/.test(firstLineRaw);

  if (isHeader) {
    const stripped = firstLineRaw.replace(/^#+\s+/, '').trim();
    const words = stripped.split(/\s+/).slice(0, 6).join(' ');
    const title = words.length > 40 ? words.slice(0, 40) + '…' : words;
    return title.replace(/^["'#\s]+|["'\s]+$/g, '').trim();
  }

  // Si es texto libre / dictado de voz:
  // 1. Limpiar muletillas conversacionales y aperturas típicas de dictado de forma iterativa
  let processed = clean;
  let prevText;
  do {
    prevText = processed;
    processed = processed.replace(/^(?:hola|bueno|mira|oye|por favor|acabo de|quería anotar que|quiero anotar que|estaba pensando que|recordar que|recordatorio:|nota:|anotar que|acordarse de|tengo que|tenemos que|hay que|hoy día|hoy|ayer|mañana|fuimos a|vamos a|se debe|estuvimos|estuve)\s+/i, '').trim();
  } while (processed !== prevText);

  // 2. Extraer la primera frase conceptual
  const sentences = processed.split(/[.!?\n]+/).map(s => s.trim()).filter(Boolean);
  const firstSentence = sentences[0] || processed;
  const rawWords = firstSentence.split(/\s+/).filter(Boolean);

  let candidate;
  if (rawWords.length <= 6) {
    candidate = rawWords.join(' ');
  } else {
    // Si la oración es larga, omitir artículos conectores iniciales innecesarios
    const filtered = rawWords.filter((w, i) => {
      const lower = w.toLowerCase();
      if (i === 0 && ['un', 'una', 'unos', 'unas', 'el', 'la', 'los', 'las', 'de', 'para', 'en'].includes(lower)) return false;
      return true;
    });
    candidate = filtered.slice(0, 6).join(' ');
  }

  if (candidate.length > 0) {
    candidate = candidate.charAt(0).toUpperCase() + candidate.slice(1);
  }

  // Limpiar conectores y artículos sueltos al final
  candidate = candidate.replace(/\s+(?:y|e|o|u|de|para|con|en|a|del|al|el|la|los|las|un|una)$/i, '').trim();

  return candidate.replace(/[.,:;!?]+$/, '').trim();
}

export function fallbackSummarize(text) {
  const clean = (text || '').trim();
  if (!clean) return '';
  const sentences = clean.split(/[.\n]+/).map(s => s.trim()).filter(Boolean);
  return sentences.slice(0, 3).map(s => `• ${s}`).join('\n');
}

export function fallbackExtractTasks(text) {
  const clean = (text || '').trim();
  if (!clean) return '';
  const lines = clean.split('\n').map(l => l.trim()).filter(Boolean);
  const tasks = lines.filter(l => /hacer|comprar|llamar|enviar|revisar|pendiente|tarea|ir a|pagar/i.test(l));
  return tasks.length > 0
    ? tasks.map(t => `• ${t.replace(/^[•\-\s]+/, '')}`).join('\n')
    : '';
}

export function fallbackTitleAndTags(text, rawText = '') {
  let title = '';
  let tags = [];
  if (rawText) {
    try {
      const cleanJson = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
      const parsed = JSON.parse(cleanJson);
      if (typeof parsed.title === 'string') title = parsed.title;
      if (Array.isArray(parsed.tags)) tags = parsed.tags;
    } catch {
      title = '';
      tags = [];
    }
  }
  return {
    action: 'title_and_tags',
    title,
    tags,
    fallback: true
  };
}

export function fallbackTranslate(text, targetLang = 'en') {
  const clean = (text || '').trim();
  if (!clean) return '';
  return `[Servicio de traducción no disponible temporalmente (${targetLang})]\n\n${clean}`;
}

export function applyFallback(action, text, rawText = '') {
  switch (action) {
    case 'suggest_title': {
      const title = fallbackSuggestTitle(text);
      return {
        action,
        title,
        result: title,
        fallback: true
      };
    }
    case 'format_dictation': {
      const result = fallbackFormatDictation(text);
      return {
        action,
        result,
        fallback: true
      };
    }
    case 'summarize': {
      const result = fallbackSummarize(text);
      return {
        action,
        result,
        fallback: true
      };
    }
    case 'extract_tasks': {
      const result = fallbackExtractTasks(text);
      return {
        action,
        result,
        fallback: true
      };
    }
    case 'title_and_tags': {
      return fallbackTitleAndTags(text, rawText);
    }
    case 'translate': {
      const result = fallbackTranslate(text, rawText);
      return {
        action,
        result,
        fallback: true
      };
    }
    default:
      return {
        action,
        result: '',
        fallback: true
      };
  }
}
