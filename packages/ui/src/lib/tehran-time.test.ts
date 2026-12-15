import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractTehranTimeLatin,
  getTehranIsoWithOffset,
  getTehranNowTime,
  getTehranTodayIso,
  getTehranWeekday,
  parseServerTimestamp,
  toTehranGregorianIsoDate,
} from './tehran-time';
import {
  formatGregorianToJalali,
  formatJalaliLong,
  formatTehranJalaliDateTime,
  formatTehranTime,
  getTodayGregorianIso,
  getTodayJalali,
  splitTehranJalaliDateTime,
} from './jalali';

test('naive MySQL UTC timestamps convert to Asia/Tehran (+03:30)', () => {
  // Exact user-reported case: 18:07:31 UTC === 21:37:31 Asia/Tehran
  assert.equal(formatTehranTime('2026-12-15 18:07:31'), '۲۱:۳۷');
  assert.equal(
    formatTehranTime('2026-12-15 18:07:31', { persianDigits: false, includeSeconds: true }),
    '21:37:31'
  );
  assert.equal(
    formatTehranJalaliDateTime('2026-12-15 18:07:31'),
    '1405/09/24 - 21:37'
  );
  assert.deepEqual(splitTehranJalaliDateTime('2026-12-15 18:07:31'), {
    dateLabel: '۱۴۰۵/۰۹/۲۴',
    timeLabel: '۲۱:۳۷',
  });
});

test('ISO-8601 strings with explicit Z or +03:30 offset convert accurately without double shifting', () => {
  assert.equal(formatTehranTime('2026-12-15T18:07:31Z'), '۲۱:۳۷');
  assert.equal(formatTehranTime('2026-12-15T21:37:31+03:30'), '۲۱:۳۷');
  assert.equal(formatTehranTime('2026-12-15 21:37:31+03:30'), '۲۱:۳۷');
  assert.equal(formatTehranTime('2026-12-15T19:07:31+01:00'), '۲۱:۳۷');
  assert.equal(formatTehranTime('2026-12-15T18:07:31.987654Z'), '۲۱:۳۷');
  // Summer date: Iran has NO DST since 2022, so July is also +03:30
  assert.equal(formatTehranTime('2026-07-10T10:00:00Z'), '۱۳:۳۰');
});

test('midnight Tehran boundary (00:00 to 03:29 Tehran = 20:30 to 23:59 UTC) rolls calendar date forward', () => {
  // 20:29:59 UTC on Dec 15 -> 23:59:59 Tehran on Dec 15 (1405/09/24)
  assert.equal(toTehranGregorianIsoDate('2026-12-15 20:29:59'), '2026-12-15');
  assert.equal(formatGregorianToJalali('2026-12-15 20:29:59'), '1405/09/24');
  assert.equal(formatTehranTime('2026-12-15 20:29:59'), '۲۳:۵۹');

  // 20:30:00 UTC on Dec 15 -> 00:00:00 Tehran on Dec 16 (1405/09/25)
  assert.equal(toTehranGregorianIsoDate('2026-12-15 20:30:00'), '2026-12-16');
  assert.equal(formatGregorianToJalali('2026-12-15 20:30:00'), '1405/09/25');
  assert.equal(formatTehranTime('2026-12-15 20:30:00'), '۰۰:۰۰');
  assert.equal(
    formatTehranJalaliDateTime('2026-12-15 20:30:00'),
    '1405/09/25 - 00:00'
  );

  // 22:15:00 UTC on Dec 15 -> 01:45:00 Tehran on Dec 16 (1405/09/25)
  assert.equal(toTehranGregorianIsoDate('2026-12-15T22:15:00Z'), '2026-12-16');
  assert.equal(formatJalaliLong('2026-12-15T22:15:00Z'), '25 آذر 1405');
  assert.equal(formatTehranTime('2026-12-15T22:15:00Z'), '۰۱:۴۵');
});

test('pure DATE and pure TIME values are never timezone-shifted', () => {
  assert.equal(parseServerTimestamp('2026-12-15'), null);
  assert.equal(toTehranGregorianIsoDate('2026-12-15'), '2026-12-15');
  assert.equal(formatGregorianToJalali('2026-12-15'), '1405/09/24');
  assert.equal(formatTehranTime('2026-12-15'), '—');
  assert.deepEqual(splitTehranJalaliDateTime('2026-12-15'), {
    dateLabel: '۱۴۰۵/۰۹/۲۴',
    timeLabel: '—',
  });

  assert.equal(parseServerTimestamp('14:30'), null);
  assert.equal(extractTehranTimeLatin('14:30'), '14:30');
  assert.equal(extractTehranTimeLatin('9:05:12', true), '09:05:12');
  assert.equal(formatTehranTime('14:30'), '۱۴:۳۰');
});

test('getTodayGregorianIso, getTodayJalali, getTehranWeekday, and getTehranIsoWithOffset respect Tehran day boundary', () => {
  // 2026-12-15T22:00:00Z is Wednesday 2026-12-16 01:30:00 in Asia/Tehran
  const lateUtc = new Date('2026-12-15T22:00:00Z');
  assert.equal(getTehranTodayIso(lateUtc), '2026-12-16');
  assert.equal(getTodayGregorianIso(lateUtc), '2026-12-16');
  assert.deepEqual(getTodayJalali(lateUtc), [1405, 9, 25]);
  assert.equal(getTehranWeekday(lateUtc), 3); // Wednesday
  assert.equal(getTehranNowTime(true, lateUtc), '01:30:00');
  assert.equal(getTehranIsoWithOffset(lateUtc), '2026-12-16T01:30:00+03:30');
});
