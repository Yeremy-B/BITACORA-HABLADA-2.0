export function uid(){ return Date.now().toString(36) + Math.random().toString(36).slice(2,7); }

// ---------- COLORES PARA CARPETAS CON NOMBRE REPETIDO ----------
export const DUPLICATE_PALETTE = ['#5B7FBD', '#8A5FBD', '#BD5F8A', '#4FA98F', '#BDA05F', '#BD725F', '#5FA0BD', '#8FA05F'];

export function normalizeName(name){ return name.trim().toLowerCase(); }

// Da el color que le toca a una carpeta NUEVA según cuántas ya existen con ese mismo nombre
export function colorForNewFolder(name, existingFolders){
  const norm = normalizeName(name);
  const sameNameCount = existingFolders.filter(f => normalizeName(f.name) === norm).length;
  if(sameNameCount === 0) return null; // primera con ese nombre: sin color especial
  return DUPLICATE_PALETTE[(sameNameCount - 1) % DUPLICATE_PALETTE.length];
}

// Revisa TODAS las carpetas cargadas y corrige colores si faltan (p.ej. datos antiguos)
export function normalizeAllFolderColors(folders){
  const groups = {};
  folders.slice().sort((a,b) => a.createdAt - b.createdAt).forEach(f => {
    const norm = normalizeName(f.name);
    groups[norm] = groups[norm] || [];
    groups[norm].push(f);
  });
  let changed = false;
  Object.values(groups).forEach(group => {
    group.forEach((f, idx) => {
      const expected = idx === 0 ? null : DUPLICATE_PALETTE[(idx - 1) % DUPLICATE_PALETTE.length];
      if(f.color !== expected){ f.color = expected; changed = true; }
    });
  });
  return changed;
}

export function formatDate(ts){
  if(!ts) return '';
  const now = Date.now();
  const diff = now - ts;
  if(diff >= 0 && diff < 60000){
    return 'Ahora mismo';
  }
  if(diff >= 60000 && diff < 3600000){
    const mins = Math.floor(diff / 60000);
    return `Hace ${mins} min`;
  }
  const d = new Date(ts);
  const today = new Date();
  const isToday = d.getDate() === today.getDate() &&
                  d.getMonth() === today.getMonth() &&
                  d.getFullYear() === today.getFullYear();
  const timeStr = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  if(isToday){
    return `Hoy, ${timeStr}`;
  }
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const isYesterday = d.getDate() === yesterday.getDate() &&
                      d.getMonth() === yesterday.getMonth() &&
                      d.getFullYear() === yesterday.getFullYear();
  if(isYesterday){
    return `Ayer, ${timeStr}`;
  }
  return d.toLocaleDateString('es-ES', { day: '2-digit', month: 'short' }) + ' · ' + timeStr;
}

const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
};

export function escapeHtml(s){
  return String(s ?? '').replace(/[&<>"']/g, ch => HTML_ESCAPE_MAP[ch]);
}

export function sanitizeHexColor(color){
  if(typeof color !== 'string') return null;
  const trimmed = color.trim();
  return /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(trimmed) ? trimmed : null;
}

export function splitTextForSpeech(text, maxLength = 180){
  if(!text || typeof text !== 'string') return [];
  const safeMax = Math.max(20, Number(maxLength) || 180);
  const len = text.length;
  const chunks = [];
  let pos = 0;

  while(pos < len){
    while(pos < len && /\s/.test(text[pos])) pos++;
    if(pos >= len) break;

    const remaining = len - pos;
    const windowEnd = Math.min(len, pos + safeMax);
    const slice = text.slice(pos, windowEnd);
    let splitEnd = len;

    // 1. Respetar saltos de párrafo (línea en blanco) dentro de la ventana
    const paraMatch = /\r?\n[ \t]*\r?\n/.exec(slice);
    if(paraMatch && paraMatch.index > 0){
      splitEnd = pos + paraMatch.index;
    } else if(remaining > safeMax){
      // 2. Buscar el último salto de línea simple dentro de la ventana
      const lineBreak = slice.lastIndexOf('\n');
      if(lineBreak > 0){
        splitEnd = pos + lineBreak;
      } else {
        // 3. Buscar el último cierre de oración (. ! ? …) seguido de espacio o fin
        let bestEnd = -1;
        const sentenceRegex = /[.!?…]+(?=\s|$)/g;
        let match;
        while((match = sentenceRegex.exec(slice)) !== null){
          const candidateEnd = match.index + match[0].length;
          const nextChar = text[pos + candidateEnd];
          if(nextChar && !/\s/.test(nextChar)) continue;
          bestEnd = candidateEnd;
        }

        if(bestEnd > 0){
          splitEnd = pos + bestEnd;
        } else {
          // 4. Buscar última pausa de cláusula (, ; : — –) seguida de espacio o fin
          const clauseRegex = /[,;:\u2014\u2013]+(?=\s|$)/g;
          while((match = clauseRegex.exec(slice)) !== null){
            const candidateEnd = match.index + match[0].length;
            const nextChar = text[pos + candidateEnd];
            if(nextChar && !/\s/.test(nextChar)) continue;
            bestEnd = candidateEnd;
          }

          if(bestEnd > 0){
            splitEnd = pos + bestEnd;
          } else if(windowEnd < len && /\s/.test(text[windowEnd])){
            // 5. El borde de ventana cae exactamente en un límite de palabra
            splitEnd = windowEnd;
          } else {
            // 6. Retroceder al último espacio en blanco dentro de la ventana
            let wsIdx = -1;
            for(let i = slice.length - 1; i > 0; i--){
              if(/\s/.test(slice[i])){
                wsIdx = i;
                break;
              }
            }
            splitEnd = wsIdx > 0 ? (pos + wsIdx) : windowEnd;
          }
        }
      }
    }

    const chunkText = text.slice(pos, splitEnd).replace(/\s+$/, '');
    if(chunkText.length > 0){
      chunks.push({ text: chunkText, offset: pos });
    }
    pos = splitEnd;
  }

  const speakable = chunks.filter(c => /[\p{L}\p{N}]/u.test(c.text));
  return speakable.length > 0 ? speakable : chunks;
}

