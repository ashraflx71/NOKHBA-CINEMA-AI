// Rights UI gates for NOKHBA CINEMA.
// This is a conservative display layer, not legal verification.
// Keep official embeds unchanged; never infer download or ad rights from an embed URL.
const noteText = [
  'حالة الحقوق: المراجعة الأولية فقط؛ المشاهدة من المصدر الرسمي المضمّن الحالي.',
  'التنزيل: غير متاح حالياً.',
  'الإعلانات: معلّقة حتى توثيق الحق التجاري ومصدر الترخيص.'
].join(' ');

for (const card of document.querySelectorAll('.film-library .film-card')) {
  if (card.querySelector('[data-rights-review-note]')) continue;
  const note = document.createElement('p');
  note.dataset.rightsReviewNote = 'true';
  note.textContent = noteText;
  note.setAttribute('role', 'note');
  note.style.cssText = 'margin:8px 0 0;padding:10px;border-right:3px solid #b38c50;background:#1a1712;color:#d8c8ad;font-size:12px;line-height:1.9';
  card.append(note);
}
