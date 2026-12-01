import { VERDICT_LABEL, sourceName } from '../../lib/format';
import type { ApplicationItem } from '../../lib/types';
import { STAGE_LABEL } from './stages';
import { interviewed } from './stats';

// The applications as a CSV file the user can open in Excel or Sheets (docs/web-design.md §8.4.6).
// A cell that starts with = + - @ is formula text to a spreadsheet: company names come from job
// postings, so such a cell is prefixed with ' and stays text (CSV injection).
function cell(v: string | number | null): string {
  let s = v === null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const day = (iso: string | null) => (iso ? iso.slice(0, 10) : '');

export function applicationsCsv(apps: ApplicationItem[]): string {
  const head = ['Company', 'Job title', 'Stage', 'Applied on', 'Reached interview', 'Source', 'Match', 'Score', 'Link'];
  const rows = apps.map((a) => [
    a.company,
    a.title,
    STAGE_LABEL[a.status] ?? a.status,
    day(a.appliedAt),
    interviewed(a) ? 'Yes' : 'No',
    a.source === 'manual' ? 'Added by you' : sourceName(a),
    a.match ? VERDICT_LABEL[a.match.verdict] : '',
    a.match?.overallScore ?? null,
    a.sourceUrl,
  ]);
  // Excel reads a UTF-8 file correctly only with a byte-order mark; CRLF is what CSV specifies.
  return '﻿' + [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

export function downloadCsv(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
