// Check-in PDFs, built on demand from the saved records (never stored or overwritten):
// - one check-in, for its card in the chat;
// - the living progress report: intake baseline, every check-in, the weight trend,
//   strength records and training adherence, always rendered from the latest data.
import React, { useState } from 'react';
import { FileText } from 'lucide-react';
import { useApp } from './context.js';
import { pageWriter } from './pdf.js';
import { PdfPreview } from './IntakePdf.jsx';
import { intakeRows } from './IntakeFlow.jsx';
import { answerFor, hasAnswer, schemaFor } from './checkin-model.js';
import { checkinHighlights } from './ecosystem/checkin-service.js';
import { getFile } from './store.js';
import { language, t, formatDate } from './i18n.js';

const safeName = (name) => String(name || 'Client').trim().replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_|_$/g, '') || 'Client';
export const checkinFileName = (client, row) => `CheckIn_${safeName(client.name)}_${row.date}.pdf`;
export const livingFileName = (client) => `Progress_Report_${safeName(client.name)}.pdf`;
const longDate = (d) => formatDate(new Date(`${d}T12:00:00`), { day: 'numeric', month: 'long', year: 'numeric' });
const signed = (n) => (n > 0 ? `+${n}` : String(n));

function header(w, brand, eyebrow, title, subtitle) {
  w.text((brand || 'AVALEN').toUpperCase(), { size: 22, weight: 700, tracking: 8 });
  w.space(48);
  w.text(eyebrow, { size: 20, weight: 600, color: '#8a6f42', font: 'ui-monospace, Menlo, monospace', tracking: 3 });
  w.space(8);
  w.text(title, { size: 60, weight: 700, gap: 1.15 });
  if (subtitle) { w.space(8); w.text(subtitle, { size: 24, color: '#6b6b64' }); }
}
function section(w, title) { w.space(40); w.text(title, { size: 30, weight: 700 }); w.space(6); w.rule('#141414'); }
function stats(w, items) {
  const { ctx, W, M } = w, width = (W - 2 * M) / items.length, top = w.y + 10, rtl = language() === 'ar';
  items.forEach(([value, label], i) => {
    const x = rtl ? W - M - i * width : M + i * width;
    ctx.textAlign = rtl ? 'right' : 'left';
    ctx.fillStyle = '#141414'; ctx.font = '700 48px Manrope, Arial, sans-serif'; ctx.fillText(String(value), x, top + 48);
    ctx.fillStyle = '#6b6b64'; ctx.font = '400 22px Manrope, Arial, sans-serif'; ctx.fillText(label, x, top + 84);
  });
  w.y = top + 110;
}

// A simple weight trend: points spaced by date, the first and last values labelled.
function weightChart(w, points) {
  if (points.length < 2) { w.text(t('A trend appears after two weigh-ins.'), { size: 22, color: '#6b6b64' }); return; }
  const height = 300, top = w.y + 20;
  if (top + height > w.H - w.M) { w.space(height + 60); }
  const { ctx, W, M } = w, left = M + 70, right = W - M - 10, y0 = w.y + 20, bottom = y0 + height;
  const xs = points.map((p) => Date.parse(`${p.date}T12:00:00`)), ys = points.map((p) => p.value);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys) - 0.5, maxY = Math.max(...ys) + 0.5;
  const px = (x) => left + ((x - minX) / Math.max(1, maxX - minX)) * (right - left);
  const py = (y) => bottom - ((y - minY) / Math.max(0.1, maxY - minY)) * height;
  ctx.strokeStyle = '#e4e4de'; ctx.lineWidth = 2;
  for (let i = 0; i <= 4; i++) { const y = y0 + (height / 4) * i; ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(right, y); ctx.stroke(); }
  ctx.fillStyle = '#8a8a82'; ctx.font = '400 20px Manrope, Arial, sans-serif'; ctx.textAlign = 'right';
  [maxY, (maxY + minY) / 2, minY].forEach((v, i) => ctx.fillText(v.toFixed(1), left - 12, y0 + (height / 2) * i + 7));
  ctx.strokeStyle = '#1f7a47'; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.beginPath();
  points.forEach((p, i) => { const x = px(xs[i]), y = py(p.value); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
  ctx.stroke();
  ctx.fillStyle = '#1f7a47';
  points.forEach((p, i) => { ctx.beginPath(); ctx.arc(px(xs[i]), py(p.value), 7, 0, Math.PI * 2); ctx.fill(); });
  ctx.fillStyle = '#6b6b64'; ctx.textAlign = 'left'; ctx.fillText(formatDate(new Date(xs[0]), { day: 'numeric', month: 'short' }), left, bottom + 34);
  ctx.textAlign = 'right'; ctx.fillText(formatDate(new Date(xs.at(-1)), { day: 'numeric', month: 'short' }), right, bottom + 34);
  w.y = bottom + 56;
}

function checkinRows(w, row) {
  for (const f of schemaFor(row)) {
    if (f.type === 'photos') continue;
    const value = answerFor(row, f);
    if (!hasAnswer(value)) continue;
    w.row(t(f.label), `${value}${f.unit ? ` ${t(f.unit)}` : ''}`);
  }
  if (row.updateText) w.row(t('Update'), row.updateText);
  const photos = (row.answers?.photos || row.photos || []).length;
  if (row.reviewed && row.response) w.row(t('Coach feedback'), row.response);
}

// The check-in's photos, two to a row, each kept in its own proportions inside its frame.
async function photoGrid(w, row) {
  const photos = (row.answers?.photos || row.photos || []).slice(0, 4);
  if (!photos.length) return;
  const images = [];
  for (const photo of photos) {
    try { const blob = await getFile(photo.id); if (blob) images.push({ photo, image: await createImageBitmap(blob) }); } catch { /* a photo that can't be read is skipped */ }
  }
  if (!images.length) { w.row(t('Progress photos'), t('{count} attached in the app', { count: photos.length })); return; }
  section(w, t('Progress photos'));
  const gap = 28, width = (w.W - 2 * w.M - gap) / 2, height = Math.round(width * 4 / 3), rtl = language() === 'ar';
  for (let i = 0; i < images.length; i += 2) {
    w.ensure(height + 70);
    const top = w.y + 16;
    images.slice(i, i + 2).forEach(({ photo, image }, j) => {
      const left = rtl ? w.W - w.M - (j + 1) * width - j * gap : w.M + j * (width + gap);
      const { ctx } = w;
      ctx.fillStyle = '#f2f2ee'; ctx.fillRect(left, top, width, height);
      const scale = Math.min(width / image.width, height / image.height), dw = image.width * scale, dh = image.height * scale;
      ctx.drawImage(image, left + (width - dw) / 2, top + (height - dh) / 2, dw, dh);
      ctx.fillStyle = '#6b6b64'; ctx.font = '400 22px Manrope, Arial, sans-serif'; ctx.textAlign = rtl ? 'right' : 'left';
      ctx.fillText(photo.pose === 'front' ? t('Front') : photo.pose === 'side' ? t('Side or back') : photo.pose === 'back' ? t('Back') : t('Photo'), rtl ? left + width : left, top + height + 32);
    });
    w.y = top + height + 48;
  }
}

export async function renderCheckinPages({ data, client, row }) {
  await document.fonts?.ready;
  const w = pageWriter({ rtl: language() === 'ar' });
  const h = checkinHighlights(data, client, row);
  header(w, data.coach.brand, t('CHECK-IN {number}', { number: h.number }), t(client.name), longDate(row.date));
  w.space(24);
  // The first check-in compares with the weight given in the intake.
  const intakeKg = Number(client.intake?.answers?.weightKg);
  const sinceIntake = h.delta == null && h.weight != null && Number.isFinite(intakeKg) && intakeKg > 0 ? Math.round((h.weight - intakeKg) * 10) / 10 : null;
  stats(w, [
    [h.weight != null ? `${h.weight} kg` : '—', h.delta != null ? t('{delta} kg since last', { delta: signed(h.delta) }) : sinceIntake != null ? t('{delta} kg since intake', { delta: signed(sinceIntake) }) : t('Weight')],
    [h.adherence != null ? `${h.adherence}%` : '—', t('{done} of {planned} sessions', { done: h.sessions, planned: h.planned })],
    [row.reviewed ? t('Reviewed') : t('Pending'), t('Coach review')],
  ]);
  section(w, t('Answers'));
  checkinRows(w, row);
  await photoGrid(w, row);
  w.footer((page, total) => `${t(client.name)} · ${t('Page {page} of {total}', { page, total })}`);
  return w.pages;
}

export async function renderLivingPages({ data, client }) {
  await document.fonts?.ready;
  const w = pageWriter({ rtl: language() === 'ar' });
  const rows = data.checkins.filter((r) => r.clientId === client.id).sort((a, b) => a.date.localeCompare(b.date));
  const sessions = data.sessions.filter((s) => s.clientId === client.id).sort((a, b) => a.date.localeCompare(b.date));
  header(w, data.coach.brand, t('PROGRESS REPORT'), t(client.name), t('Updated {date} · For {coach}', { date: longDate(new Date().toISOString().slice(0, 10)), coach: t(data.coach.name) }));
  const weights = [
    ...data.measurements.filter((m) => m.clientId === client.id && Number.isFinite(Number(m.weight))).map((m) => ({ date: m.date, value: Number(m.weight) })),
  ];
  for (const r of rows) { const v = Number(r.answers?.weight ?? r.weight); if (Number.isFinite(v) && !weights.some((p) => p.date === r.date)) weights.push({ date: r.date, value: v }); }
  weights.sort((a, b) => a.date.localeCompare(b.date));
  const recent = rows.slice(-4).map((r) => checkinHighlights(data, client, r)).filter((h) => h.adherence != null);
  w.space(24);
  stats(w, [
    [weights.length ? `${weights.at(-1).value} kg` : '—', weights.length > 1 ? t('{delta} kg since {date}', { delta: signed(Math.round((weights.at(-1).value - weights[0].value) * 10) / 10), date: formatDate(new Date(`${weights[0].date}T12:00:00`), { day: 'numeric', month: 'short' }) }) : t('Latest weight')],
    [rows.length, t('Check-ins')],
    [recent.length ? `${Math.round(recent.reduce((n, h) => n + h.adherence, 0) / recent.length)}%` : '—', t('Recent adherence')],
  ]);
  if (client.intake?.answers) { section(w, t('Intake baseline')); for (const [label, value] of intakeRows(client.intake.answers)) w.row(t(label), String(value)); }
  section(w, t('Weight trend'));
  weightChart(w, weights.slice(-20));
  section(w, t('Check-ins'));
  if (!rows.length) w.text(t('No check-ins yet.'), { size: 22, color: '#6b6b64' });
  for (const r of [...rows].reverse()) {
    const h = checkinHighlights(data, client, r);
    w.row(longDate(r.date), [h.weight != null ? `${h.weight} kg${h.delta != null ? ` (${signed(h.delta)})` : ''}` : null, h.adherence != null ? t('Adherence {value}%', { value: h.adherence }) : null, r.reviewed ? t('Reviewed') : t('Pending review')].filter(Boolean).join(' · '));
  }
  const records = sessions.flatMap((s) => (s.prs || []).map((name) => ({ name, date: s.date })));
  section(w, t('Strength records'));
  if (!records.length) w.text(t('Personal records appear here as they happen.'), { size: 22, color: '#6b6b64' });
  for (const r of records.slice(-12).reverse()) w.row(t(r.name), longDate(r.date));
  section(w, t('Training'));
  w.row(t('Workouts logged'), String(sessions.length));
  if (sessions.length) w.row(t('Since'), longDate(sessions[0].date));
  w.space(30);
  w.text(t('Built from the records in Avalen at the time it was opened. Shared privately between the client and their coach.'), { size: 20, color: '#8a8a82' });
  w.footer((page, total) => `${t(client.name)} · ${t('Page {page} of {total}', { page, total })}`);
  return w.pages;
}

export function CheckinPdfButton({ client, row }) {
  const { data } = useApp();
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className="pdf-pill" onClick={() => setOpen(true)}><FileText size={16} aria-hidden="true" /><span>{t('View PDF')}</span></button>
    {open && <PdfPreview title={t('Check-in')} fileName={checkinFileName(client, row)} onClose={() => setOpen(false)} render={() => renderCheckinPages({ data, client, row })} />}
  </>;
}

export function LivingPdfButton({ client, label = 'View progress report' }) {
  const { data } = useApp();
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className="pdf-pill living-pdf" onClick={() => setOpen(true)}><FileText size={16} aria-hidden="true" /><span>{t(label)}</span></button>
    {open && <PdfPreview title={t('Progress report')} fileName={livingFileName(client)} onClose={() => setOpen(false)} render={() => renderLivingPages({ data, client })} />}
  </>;
}
