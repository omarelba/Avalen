// The intake as a clean, editorial PDF that client and coach can open from the chat card
// or the coach's intake card. Built on demand from the saved answers, so it is always
// what was sent, and never stored or cached as a separate file.
import React, { useEffect, useState } from 'react';
import { FileText, Share2, Download } from 'lucide-react';
import { useApp } from './context.js';
import { download } from './store.js';
import { Button, Modal } from './ui.jsx';
import { canvasesToPdf, pageWriter } from './pdf.js';
import { intakeRows, intakeSummary } from './IntakeFlow.jsx';
import { language, t, formatDate } from './i18n.js';

export const intakeFileName = (name = 'Client') => `Client_Intake_${String(name).trim().replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_|_$/g, '') || 'Client'}.pdf`;

export async function renderIntakePages({ intake, client, coachName, brand }) {
  await document.fonts?.ready;
  const rtl = language() === 'ar';
  const w = pageWriter({ rtl });
  w.text((brand || 'AVALEN').toUpperCase(), { size: 22, weight: 700, tracking: 8 });
  w.space(56);
  w.text(t('CLIENT INTAKE'), { size: 20, weight: 600, color: '#8a6f42', font: 'ui-monospace, Menlo, monospace', tracking: 3 });
  w.space(8);
  w.text(t(client.name), { size: 64, weight: 700, gap: 1.15 });
  w.space(10);
  w.text(`${t('Sent {date}', { date: formatDate(new Date(intake.submittedAt), { day: 'numeric', month: 'long', year: 'numeric' }) })}${coachName ? ` · ${t('For {coach}', { coach: coachName })}` : ''}`, { size: 24, color: '#6b6b64' });
  const summary = intakeSummary(intake.answers);
  if (summary) { w.space(22); w.text(summary, { size: 28, weight: 600 }); }
  if (intake.flagged) {
    w.space(26);
    w.text(t('Health answer needs a look before training starts.'), { size: 24, weight: 600, color: '#b53846' });
  }
  w.space(34);
  w.rule('#141414');
  for (const [label, value] of intakeRows(intake.answers)) w.row(t(label), String(value));
  w.space(40);
  w.text(t('Shared privately between the client and their coach.'), { size: 20, color: '#8a8a82' });
  w.footer((page, total) => `${t(client.name)} · ${t('Page {page} of {total}', { page, total })}`);
  return w.pages;
}

export function PdfPreview({ title, fileName, render, onClose }) {
  const [pages, setPages] = useState(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { let live = true; render().then((canvases) => { if (live) setPages(canvases); }).catch((e) => live && setError(e.message || t('Could not create the PDF.'))); return () => { live = false; }; }, []);
  async function save(share) {
    if (!pages || busy) return;
    setBusy(true); setError('');
    try {
      const blob = await canvasesToPdf(pages), file = new File([blob], fileName, { type: 'application/pdf' });
      if (share && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title });
      else download(blob, fileName);
    } catch (e) { if (e?.name !== 'AbortError') setError(t('Could not create the PDF. Please try again.')); }
    finally { setBusy(false); }
  }
  return <Modal title={fileName} className="pdf-preview" onClose={onClose}>
    {!pages && !error && <div className="pdf-skeleton" role="status" aria-label={t('Preparing PDF')}><i /><i /><i /></div>}
    {pages && <div className="pdf-pages">{pages.map((canvas, i) => <img key={i} src={canvas.toDataURL('image/jpeg', 0.85)} alt={t('Page {page} of {total}', { page: i + 1, total: pages.length })} />)}</div>}
    {error && <p className="error" role="alert">{error}</p>}
    <div className="exercise-sheet-actions">
      <Button disabled={!pages || busy} onClick={() => save(true)}><Share2 size={16} />{busy ? t('Preparing…') : t('Share PDF')}</Button>
      <Button secondary disabled={!pages || busy} onClick={() => save(false)}><Download size={16} />{t('Save PDF')}</Button>
    </div>
  </Modal>;
}

export function IntakePdfButton({ intake, client }) {
  const { data } = useApp();
  const [open, setOpen] = useState(false);
  if (!intake?.answers) return null;
  const name = intakeFileName(client.name);
  return <>
    <button type="button" className="pdf-pill" onClick={() => setOpen(true)}><FileText size={16} aria-hidden="true" /><span>{name}</span></button>
    {open && <PdfPreview title={t('Client intake')} fileName={name} onClose={() => setOpen(false)} render={() => renderIntakePages({ intake, client, coachName: data.coach.name, brand: data.coach.brand })} />}
  </>;
}
