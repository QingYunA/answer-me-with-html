// Hebrew. The page is right to left: <html dir="rtl"> comes from the language (src/language.js), not from this file.
// Hebrew fonts come first: Latin-only fonts in front would leave the Hebrew letters to whatever fallback font the system picks.
// `serif` is the Hebrew part of a theme's serif stack; the theme puts its own Latin fonts in front.
export default {
  id: 'he',
  language: 'he',
  langs: ['he'],
  fonts: {
    sans: '-apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans Hebrew", "Arial Hebrew", Arial, Roboto, "Helvetica Neue", sans-serif',
    serif: '"Noto Serif Hebrew", "Frank Ruehl CLM", David, "Times New Roman"',
  },
  ui: {
    width: { title: 'רוחב העמוד', pixels: 'רוחב בפיקסלים', full: 'רוחב מלא', reset: 'איפוס לברירת המחדל', left: 'הקצה השמאלי של התוכן', right: 'הקצה הימני של התוכן' },
    remark: {
      button: 'סימון', need: 'בחרו תגית כדי לשמור',
      hint: 'הערה (אופציונלי)', save: 'שמירה', remove: 'הסרה', clear: 'ניקוי כל הסימונים', clearConfirm: 'לחצו שוב כדי לנקות {n} סימונים',
      section: 'סימונים',
      kinds: { suggestion: 'הצעה', keep: 'להשאיר', question: 'שאלה', concern: 'חשש' },
    },
    theme: 'ערכת עיצוב', modeLabel: 'מצב',
    mode: { auto: 'אוטומטי', light: 'בהיר', dark: 'כהה' },
    scale: { down: 'הקטנת הטקסט', up: 'הגדלת הטקסט' },
    export: {
      button: 'ייצוא', copy: 'העתקה כתמונה', download: 'הורדת PNG', pdf: 'שמירה כ-PDF',
      working: 'מכין…', copied: 'הועתק ✓', saved: 'נשמר ✓', failed: 'הייצוא נכשל',
      unavailableBrowser: 'הדפדפן הזה אינו יכול לייצא את העמוד כתמונה.',
      unavailableClipboard: 'הדפדפן הזה אינו יכול לכתוב את התמונה ללוח.',
      unavailablePolicy: 'התצוגה המקדימה הזו אינה מאפשרת העתקה.',
      unverifiedEffect: 'ייתכן שהייצוא לא יעבוד כראוי בדפדפן הזה.',
    },
    copy: 'העתקת המקור', done: 'הועתק ✓', failed: 'ההעתקה נכשלה', copyCode: 'העתקה',
    update: { button: 'גרסה חדשה {version}', current: 'הגרסה שלכם {current}. הגרסה החדשה נמצאה כשהדף נוצר.', whatsNew: 'מה חדש בגרסה:', run: 'הריצו בטרמינל:', agent: 'או בקשו מה-Agent:', agentText: 'עדכן את answer-me-with-html', notes: 'מה חדש' },
    live: { updated: 'הדף עודכן', reload: 'רענון' },
    reply: {
      button: 'תגובה', comment: 'הערה', commentHint: 'ההערה שלך על החלק הזה', title: 'התגובה שלך',
      hint: 'העתיקו והדביקו בשיחה עם הסוכן; הוא ימשיך לפי הבחירות וההערות שלכם.', copy: 'העתקת התגובה', copyFailed: 'ההעתקה נכשלה — הקישו Cmd/Ctrl+C', close: 'סגירה', suggested: 'מומלץ',
      empty: 'קודם בחרו אפשרות או כתבו הערה על אחד החלקים.', decisions: 'החלטות', comments: 'הערות',
      confirmed: 'ההמלצה אושרה', untouched: 'לא נענה; מומלץ', was: 'היה',
      typed: 'שורות שמתחילות ב-">" הן טקסט שהקורא הקליד.',
      raw: 'הצגת הטקסט שיועתק', preview: 'תצוגה מקדימה',
      count: { answered: 'נענו: {n}', comments: 'הערות: {n}', remarks: 'סימונים: {n}' },
    },
    closeAfter: { closing: 'הלשונית תיסגר בעוד {n} שניות', keep: 'להשאיר פתוחה', closeFailed: 'התגובה הועתקה. אפשר לסגור את הלשונית.' },
    toc: 'תוכן העניינים', flow: 'תרשים זרימה', state: 'תרשים מצבים', sequence: 'תרשים רצף', er: 'תרשים ישויות וקשרים', class: 'תרשים מחלקות', colon: ': ', sep: ', ',
    expand: 'הגדלת התרשים', close: 'סגירה', diagram: 'מציג התרשים', image: { open: 'פתיחת התמונה', close: 'סגירת התמונה' },
    delta: { added: 'נוסף', removed: 'הוסר', changed: 'שונה', view: 'תצוגה', before: 'לפני', changes: 'שינויים', after: 'אחרי' },
    generated: 'נוצר באמצעות', limits: { value: '{value} מתוך {limit}', limit: 'עד {limit}' },
    chart: { name: 'תרשים', data: 'נתונים', value: 'ערך', share: 'חלק' },
    api: { path: 'פרמטרים בנתיב', query: 'פרמטרים בשאילתה', headers: 'כותרות', request: 'בקשה', response: 'תגובה', field: 'שדה', type: 'טיפוס', description: 'תיאור', requirement: 'דרישה', required: 'חובה', optional: 'רשות' },
    table: { filter: 'סינון הטבלה' },
    steps: { prev: '→ הקודם', next: 'הבא ←', count: 'שלב {n} מתוך {m}: {item}', hint: 'לחצו על פריט או על מספר שורה; ← → למעבר, Esc לביטול', hintExplain: 'לחצו על פריט או על שלב; ← → למעבר, Esc לביטול', bar: 'בקרת שלבים', idle: '{m} שלבים', node: 'שלב {n}: {item}', list: 'שלבים', line: 'שורה {n}', lines: 'שורות {from}-{to}' },
    explorer: { play: 'הפעלה', stop: 'עצירה', documentView: 'תצוגת מסמך', explorerView: 'תצוגת סייר', related: 'צמתים קשורים', items: 'פריטים', back: 'חזרה לרשימה', incoming: 'נכנס', outgoing: 'יוצא', twoWay: 'דו-כיווני', zoomIn: 'הגדלה', zoomOut: 'הקטנה', fit: 'התאמה למסך', collapse: 'כיווץ סרגל הצד', expand: 'הרחבת סרגל הצד', resize: 'שינוי רוחב סרגל הצד', selected: 'נבחר: {name}', cleared: 'הבחירה נוקתה', open: 'פתיחה', openNamed: 'פתיחת {title}', breadcrumb: 'פירורי לחם', opened: 'נפתחה רמה {id}: {title}' },
  },
  // Names for the frontmatter keys an agent writes most (`author: …`), shown under the title. Other keys show as written.
  metaKeys: {
    author: 'מאת', by: 'מאת', date: 'תאריך', updated: 'עודכן', time: 'שעה', source: 'מקור', sources: 'מקורות', version: 'גרסה',
    status: 'סטטוס', owner: 'אחראי', team: 'צוות', project: 'פרויקט', audience: 'קהל יעד', reviewer: 'בודק', reviewers: 'בודקים',
    license: 'רישיון', licence: 'רישיון', model: 'מודל', repo: 'ריפו', branch: 'ענף', tags: 'תגיות', for: 'עבור', ref: 'הפניה',
  },
  // The word after a change count above one ("+4 נוספו"); the ui.delta words are the singular, for one item and for a node badge.
  deltaCounts: { added: 'נוספו', removed: 'הוסרו', changed: 'שונו' },
  // The render time under the page reads day.month.year, the Israeli way.
  dateOrder: 'dmy',
  videoUi: {
    play: 'הפעלה', pause: 'השהיה', chapters: 'פרקים', speed: 'מהירות', export: 'ייצוא',
    drawn: 'שורטט', date: 'תאריך', scenes: 'סצנות', duration: 'משך', sheet: 'גיליון {n} מתוך {total}',
  },
};
