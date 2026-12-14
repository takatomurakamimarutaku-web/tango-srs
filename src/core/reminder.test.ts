import { describe, expect, it } from 'vitest';
import { badgeCount, buildReminderIcs, escapeIcsText, foldIcsLine, parseReminderTime, reminderStartDate, REMINDER_UID } from './reminder';

describe('parseReminderTime', () => {
  it('HH:MM を受け付ける', () => {
    expect(parseReminderTime('00:00')).toEqual({ hour: 0, minute: 0 });
    expect(parseReminderTime('07:05')).toEqual({ hour: 7, minute: 5 });
    expect(parseReminderTime('23:59')).toEqual({ hour: 23, minute: 59 });
  });
  it('範囲外・桁不足・秒つきは受け付けない', () => {
    for (const s of ['24:00', '12:60', '7:05', '07:5', '', '07:05:00', 'ab:cd']) expect(parseReminderTime(s), s).toBeNull();
  });
});

describe('escapeIcsText / foldIcsLine', () => {
  it('\\ ; , 改行をエスケープする', () => {
    expect(escapeIcsText('a\\b;c,d\ne')).toBe('a\\\\b\;c\\,d\\ne');
  });
  it('75バイトを超える行を折り返し、マルチバイト文字を分割しない', () => {
    const line = 'DESCRIPTION:' + 'あ'.repeat(40); // 12 + 120 バイト
    const folded = foldIcsLine(line);
    const parts = folded.split('\r\n');
    expect(parts.length).toBeGreaterThan(1);
    const enc = new TextEncoder();
    for (const p of parts) expect(enc.encode(p).length).toBeLessThanOrEqual(75);
    for (const p of parts.slice(1)) expect(p.startsWith(' ')).toBe(true);
    expect(parts.map((p, i) => (i === 0 ? p : p.slice(1))).join('')).toBe(line);
  });
  it('短い行はそのまま', () => {
    expect(foldIcsLine('BEGIN:VEVENT')).toBe('BEGIN:VEVENT');
  });
});

describe('buildReminderIcs', () => {
  const base = {
    time: '20:30',
    startDate: '2026-12-14',
    title: 'Oboé: 今日の復習',
    description: '復習の時間です, がんばろう',
    url: 'https://example.github.io/tango-srs/',
    now: new Date(Date.UTC(2026, 11, 14, 6, 19, 5)),
  };
  it('毎日くり返し、時刻ちょうどに通知する予定を作る', () => {
    const ics = buildReminderIcs(base);
    expect(ics.endsWith('\r\n')).toBe(true);
    const lines = ics.split('\r\n');
    expect(lines[0]).toBe('BEGIN:VCALENDAR');
    expect(lines).toContain(`UID:${REMINDER_UID}`);
    expect(lines).toContain('DTSTAMP:20261214T061905Z');
    expect(lines).toContain('DTSTART:20261214T203000');
    expect(lines).toContain('DTEND:20261214T204500');
    expect(lines).toContain('RRULE:FREQ=DAILY');
    expect(lines).toContain('SUMMARY:Oboé: 今日の復習');
    expect(lines).toContain('BEGIN:VALARM');
    expect(lines).toContain('TRIGGER:PT0M');
    expect(ics).toContain('復習の時間です\\, がんばろう');
    // フローティング時刻(Z や TZID を付けない)
    expect(ics).not.toMatch(/DTSTART[^:]*:\d{8}T\d{6}Z/);
    expect(ics).not.toContain('TZID');
  });
  it('日付をまたぐ終了時刻', () => {
    const ics = buildReminderIcs({ ...base, time: '23:50', startDate: '2026-12-31' });
    expect(ics).toContain('DTSTART:20261231T235000');
    expect(ics).toContain('DTEND:20270101T000500');
  });
  it('不正な時刻はエラー', () => {
    expect(() => buildReminderIcs({ ...base, time: '25:00' })).toThrow();
  });
});

describe('reminderStartDate', () => {
  it('時刻前なら今日、時刻ちょうど以降なら明日', () => {
    expect(reminderStartDate('2026-12-14', 19 * 60 + 59, '20:00')).toBe('2026-12-14');
    expect(reminderStartDate('2026-12-14', 20 * 60, '20:00')).toBe('2026-12-15');
    expect(reminderStartDate('2026-12-31', 23 * 60, '07:00')).toBe('2027-01-01');
  });
});

describe('badgeCount', () => {
  it('出題対象と1日の残りの小さいほう。負にしない', () => {
    expect(badgeCount(12, 30)).toBe(12);
    expect(badgeCount(80, 30)).toBe(30);
    expect(badgeCount(5, 0)).toBe(0);
    expect(badgeCount(-1, 3)).toBe(0);
  });
});
