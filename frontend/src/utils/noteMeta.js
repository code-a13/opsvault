const META_REGEX = /^<!--ops:(\{[^\n]*\})-->\r?\n?/;

export const NOTE_COLORS = [
  { key: 'default', label: 'Default', swatch: '#6366f1' },
  { key: 'blue', label: 'Sky Blue', swatch: '#2563eb' },
  { key: 'green', label: 'Mint Fix', swatch: '#059669' },
  { key: 'amber', label: 'Amber Note', swatch: '#d97706' },
  { key: 'rose', label: 'Critical', swatch: '#e11d48' },
  { key: 'slate', label: 'Neutral', swatch: '#475569' }
];

export const DEFAULT_NOTE_SETTINGS = {
  fontFamily: 'sans',     // 'sans' | 'mono'
  fontSize: 'md',         // 'sm' | 'md' | 'lg'
  wordWrap: true,
  showLineCopy: true,     // hover copy button on every line
  copyIncludeTitle: false // whether Copy includes note title
};

export const NOTE_TEMPLATES = [
  {
    label: 'Root Cause & Fix',
    title: 'Root Cause & Resolution',
    color: 'green',
    body: [
      '# Root Cause',
      '- ',
      '',
      '# Resolution Steps',
      '1) ',
      '2) ',
      '',
      '# Verification',
      '- [ ] Verified in account',
      '- [ ] Updated client / ticket'
    ].join('\n')
  },
  {
    label: 'Portal / Payer IDs',
    title: 'Clearinghouse & Payer IDs',
    color: 'blue',
    body: [
      '1) Etactics ~ Portal verification',
      'Default payerId: ',
      '',
      '2) CMS(Medicare) ~ Direct portal',
      'Default payerId: CMSEL'
    ].join('\n')
  },
  {
    label: 'Task Checklist',
    title: 'Action Checklist',
    color: 'amber',
    body: [
      '- [ ] Check existing payer mapping in DB',
      '- [ ] Verify clearinghouse payer ID',
      '- [ ] Apply update & test eligibility',
      '- [ ] Confirm with team'
    ].join('\n')
  }
];

export function loadNoteSettings() {
  try {
    const raw = localStorage.getItem('opsvault_note_settings');
    if (!raw) return DEFAULT_NOTE_SETTINGS;
    return { ...DEFAULT_NOTE_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_NOTE_SETTINGS;
  }
}

export function saveNoteSettings(settings) {
  try {
    localStorage.setItem('opsvault_note_settings', JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

export function parseNoteContent(raw = '') {
  const match = raw.match(META_REGEX);
  if (!match) {
    return {
      meta: { title: '', color: 'default', pinned: false, order: null },
      body: raw
    };
  }
  try {
    const parsed = JSON.parse(match[1]);
    return {
      meta: {
        title: typeof parsed.title === 'string' ? parsed.title : '',
        color: NOTE_COLORS.some((c) => c.key === parsed.color) ? parsed.color : 'default',
        pinned: Boolean(parsed.pinned),
        order: typeof parsed.order === 'number' ? parsed.order : null
      },
      body: raw.slice(match[0].length)
    };
  } catch {
    return {
      meta: { title: '', color: 'default', pinned: false, order: null },
      body: raw
    };
  }
}

export function serializeNoteContent(body = '', meta = {}) {
  const cleanMeta = {};
  if (meta.title && meta.title.trim()) cleanMeta.title = meta.title.trim();
  if (meta.color && meta.color !== 'default') cleanMeta.color = meta.color;
  if (meta.pinned) cleanMeta.pinned = true;
  if (typeof meta.order === 'number') cleanMeta.order = meta.order;

  if (Object.keys(cleanMeta).length === 0) {
    return body;
  }
  return `<!--ops:${JSON.stringify(cleanMeta)}-->\n${body}`;
}

export function stripNoteMeta(raw = '') {
  return parseNoteContent(raw).body;
}

export function sortNotes(notes = []) {
  return [...notes].sort((a, b) => {
    const ma = parseNoteContent(a.content).meta;
    const mb = parseNoteContent(b.content).meta;

    if (ma.pinned !== mb.pinned) return ma.pinned ? -1 : 1;

    const oa = ma.order ?? Number.MAX_SAFE_INTEGER;
    const ob = mb.order ?? Number.MAX_SAFE_INTEGER;
    if (oa !== ob) return oa - ob;

    return (a.id || 0) - (b.id || 0);
  });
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