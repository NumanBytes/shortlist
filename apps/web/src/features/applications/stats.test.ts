import { job } from '../../test/fixtures';
import type { ApplicationItem } from '../../lib/types';
import { applicationsCsv } from './csv';
import { applicationStats, weeksWaiting } from './stats';

const app = (over: Partial<ApplicationItem>): ApplicationItem => ({
  ...job,
  status: 'APPLIED',
  appliedAt: '2026-11-01T12:00:00Z',
  interviewedAt: null,
  ...over,
});

describe('applicationStats', () => {
  it('counts an interview even after a rejection, and a rejection as an answer', () => {
    const s = applicationStats([
      app({ id: 'a', status: 'APPLIED' }),
      app({ id: 'b', status: 'INTERVIEWING', interviewedAt: '2026-11-10T00:00:00Z' }),
      app({ id: 'c', status: 'REJECTED', interviewedAt: '2026-11-12T00:00:00Z' }), // interviewed, then no
      app({ id: 'd', status: 'REJECTED' }), // a plain no
      app({ id: 'e', status: 'WITHDRAWN' }),
    ]);
    expect(s).toMatchObject({ total: 5, waiting: 1, progress: 1, rejected: 2, withdrawn: 1, interviews: 2 });
    expect(s.interviewRate).toBe(40);
    expect(s.responseRate).toBe(60); // b, c, d answered; a waits; e withdrew
  });

  it('breaks interviews down by source and by match, biggest first', () => {
    const s = applicationStats([
      app({ id: 'a', source: 'manual', jobSource: null, match: null }),
      app({ id: 'b', status: 'OFFER', interviewedAt: '2026-11-10T00:00:00Z' }),
      app({ id: 'c' }),
    ]);
    expect(s.byMatch).toEqual([
      { key: 'Strong match', applied: 2, interviews: 1 },
      { key: 'Not scored', applied: 1, interviews: 0 },
    ]);
    expect(s.bySource.find((r) => r.key === 'Added by you')).toEqual({
      key: 'Added by you',
      applied: 1,
      interviews: 0,
    });
  });

  it('is all zeros for no applications, never NaN', () => {
    expect(applicationStats([])).toMatchObject({ total: 0, interviewRate: 0, responseRate: 0 });
  });
});

describe('weeksWaiting', () => {
  const now = new Date('2026-12-01T12:00:00Z').getTime();
  it('nudges a follow-up only after two weeks with no answer', () => {
    expect(weeksWaiting(app({ appliedAt: '2026-11-20T12:00:00Z' }), now)).toBeNull();
    expect(weeksWaiting(app({ appliedAt: '2026-11-10T12:00:00Z' }), now)).toBe(3);
    expect(weeksWaiting(app({ status: 'REJECTED', appliedAt: '2026-10-01T12:00:00Z' }), now)).toBeNull();
  });
});

describe('applicationsCsv', () => {
  it('quotes what needs quoting and defuses spreadsheet formulas', () => {
    const csv = applicationsCsv([app({ company: '=HYPERLINK("x")', title: 'Dev, "Senior"' })]);
    const [head, row] = csv.replace('﻿', '').trim().split('\r\n');
    expect(head).toBe('Company,Job title,Stage,Applied on,Reached interview,Source,Match,Score,Link');
    expect(row).toMatch(/^"'=HYPERLINK\(""x""\)","Dev, ""Senior""",Applied,2026-11-01,No,/);
  });
});
