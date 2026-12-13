const LEGACY_META_REGEX = /^<!--ops:(\{[^\n]*\})-->\r?\n?/;

export const NOTE_COLORS = [
  { key: 'default', label: 'Default', swatch: '#6366f1' },
  { key: 'blue', label: 'Blue', swatch: '#2563eb' },
  { key: 'green', label: 'Green', swatch: '#059669' },
  { key: 'amber', label: 'Amber', swatch: '#d97706' },
  { key: 'rose', label: 'Rose', swatch: '#e11d48' },
  { key: 'slate', label: 'Slate', swatch: '#475569' }
];

export const NOTE_TEMPLATES = [
  {
    label: 'Root Cause & Fix',
    title: 'Root Cause & Resolution',
    color: 'green',
    html:
      '<h3>Root Cause</h3><p></p>' +
      '<h3>Resolution Steps</h3><ol><li><p></p></li></ol>' +
      '<h3>Verification</h3><ul data-type="taskList">' +
      '<li data-type="taskItem" data-checked="false"><p>Verified in account</p></li>' +
      '<li data-type="taskItem" data-checked="false"><p>Updated ticket / team</p></li></ul>'
  },
  {
    label: 'Portal / Payer IDs',
    title: 'Clearinghouse & Payer IDs',
    color: 'blue',
    html:
      '<ol>' +
      '<li><p><strong>Etactics</strong> — Portal verification<br>Default Payer ID: <code>87726</code></p></li>' +
      '<li><p><strong>CMS (Medicare)</strong> — Direct portal<br>Default Payer ID: <code>CMSEL</code></p></li>' +
      '</ol>'
  },
  {
    label: 'Task Checklist',
    title: 'Action Checklist',
    color: 'amber',
    html:
      '<ul data-type="taskList">' +
      '<li data-type="taskItem" data-checked="false"><p>Check existing payer mapping in DB</p></li>' +
      '<li data-type="taskItem" data-checked="false"><p>Verify clearinghouse payer ID</p></li>' +
      '<li data-type="taskItem" data-checked="false"><p>Test eligibility and confirm</p></li>' +
      '</ul>'
  }
];

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function extractLegacyMeta(raw = '') {
  const match = raw.match(LEGACY_META_REGEX);
  if (!match) return { legacyMeta: {}, cleanContent: raw };
  try {
    return {
      legacyMeta: JSON.parse(match[1]),
      cleanContent: raw.slice(match[0].length)
    };
  } catch {
    return { legacyMeta: {}, cleanContent: raw.slice(match[0].length) };
  }
}

export function isHtmlContent(str = '') {
  return /<(p|h[1-6]|ul|ol|li|pre|blockquote|hr|div|br)\b/i.test(str);
}

// Converts old plain-text notes cleanly into HTML for TipTap
export function normalizeToHtml(raw = '') {
  const { cleanContent } = extractLegacyMeta(raw);
  const trimmed = cleanContent.trim();
  if (!trimmed) return '<p></p>';
  if (isHtmlContent(trimmed)) return trimmed;

  return trimmed
    .split(/\r?\n/)
    .map((line) => (line.trim() ? `<p>${escapeHtml(line)}</p>` : '<p></p>'))
    .join('');
}

// Removes unsafe tags/attributes if any before rendering HTML
export function sanitizeNoteHtml(html = '') {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script, style, iframe, object, embed').forEach((el) => el.remove());
  doc.querySelectorAll('*').forEach((el) => {
    for (const attr of [...el.attributes]) {
      if (attr.name.toLowerCase().startsWith('on')) {
        el.removeAttribute(attr.name);
      }
    }
  });
  return doc.body.innerHTML;
}

// Pure, clean plain text for Copy & .txt download (zero HTML, zero quotes, zero markdown garbage)
export function htmlToPlainText(raw = '') {
  const { cleanContent } = extractLegacyMeta(raw);
  if (!cleanContent) return '';
  if (!isHtmlContent(cleanContent)) return cleanContent.trim();

  const doc = new DOMParser().parseFromString(cleanContent, 'text/html');
  const lines = [];

  function walk(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      return node.textContent || '';
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';

    const tag = node.tagName.toLowerCase();
    if (tag === 'br') return '\n';
    if (tag === 'hr') {
      lines.push('---');
      return '';
    }

    if (tag === 'ol') {
      let idx = 1;
      for (const child of node.children) {
        if (child.tagName.toLowerCase() === 'li') {
          const text = getInlineText(child).trim();
          if (text) lines.push(`${idx}. ${text}`);
          idx++;
        }
      }
      return '';
    }

    if (tag === 'ul') {
      const isTask = node.getAttribute('data-type') === 'taskList';
      for (const child of node.children) {
        if (child.tagName.toLowerCase() === 'li') {
          const text = getInlineText(child).trim();
          if (!text) continue;
          if (isTask) {
            const done = child.getAttribute('data-checked') === 'true';
            lines.push(`${done ? '[x]' : '[ ]'} ${text}`);
          } else {
            lines.push(`- ${text}`);
          }
        }
      }
      return '';
    }

    if (['p', 'h1', 'h2', 'h3', 'h4', 'blockquote', 'pre', 'div'].includes(tag)) {
      const text = getInlineText(node);
      lines.push(text.replace(/\s+$/g, ''));
      return '';
    }

    for (const child of node.childNodes) {
      walk(child);
    }
    return '';
  }

  function getInlineText(el) {
    let out = '';
    for (const child of el.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        out += child.textContent || '';
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        const tag = child.tagName.toLowerCase();
        if (tag === 'br') out += '\n';
        else if (tag === 'input' || tag === 'label') {
          if (tag === 'label') out += getInlineText(child);
        } else {
          out += getInlineText(child);
        }
      }
    }
    return out;
  }

  for (const child of doc.body.childNodes) {
    walk(child);
  }

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function getNoteMeta(note) {
  const { legacyMeta } = extractLegacyMeta(note.content || '');
  return {
    title: note.title ?? legacyMeta.title ?? '',
    color: note.color && note.color !== 'default' ? note.color : legacyMeta.color || 'default',
    pinned: Boolean(note.pinned || legacyMeta.pinned)
  };
}

export function downloadTextFile(filename, text) {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}