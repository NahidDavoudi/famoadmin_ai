import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildImpersonationOptions,
  filterImpersonationOptions,
  getImpersonationGroupMeta,
} from './impersonation-targets';

test('buildImpersonationOptions maps user_id for teachers, excludes accounts without user_id and inactive rows', () => {
  const res = buildImpersonationOptions('teacher', [
    { id: 10, name: 'استاد بهرامی', phone: '09121111111', user_id: 105, is_active: 1 },
    { id: 11, name: 'استاد بدون حساب', phone: '09122222222', user_id: null, is_active: 1 },
    { id: 12, name: 'استاد غیرفعال', phone: '09123333333', user_id: 106, is_active: 0 },
  ]);

  assert.equal(res.missingAccountCount, 1);
  assert.equal(res.inactiveCount, 1);
  assert.equal(res.options.length, 1);
  assert.deepEqual(res.options[0], {
    userId: 105,
    entityId: 10,
    name: 'استاد بهرامی',
    phone: '09121111111',
  });
});

test('buildImpersonationOptions uses id fallback only for internal_manager', () => {
  const mgrRes = buildImpersonationOptions('internal_manager', [
    { id: 25, full_name: 'مدیر داخلی اول', phone: '09120000025', is_active: true },
  ]);
  assert.equal(mgrRes.options.length, 1);
  assert.equal(mgrRes.options[0].userId, 25);

  const studentRes = buildImpersonationOptions('student', [
    { id: 9, name: 'دانش‌آموز بدون user_id', phone: '09120000009', status: 1 },
    { id: 10, name: 'دانش‌آموز با حساب', phone: '09120000010', user_id: 88, status: 1 },
  ]);
  assert.equal(studentRes.missingAccountCount, 1);
  assert.equal(studentRes.options.length, 1);
  assert.equal(studentRes.options[0].userId, 88);
});

test('filterImpersonationOptions filters by name or phone cleanly', () => {
  const options = [
    { userId: 1, entityId: 1, name: 'علی رضایی', phone: '09121111111' },
    { userId: 2, entityId: 2, name: 'سارا محمدی', phone: '09132222222' },
  ];
  assert.equal(filterImpersonationOptions(options, 'سارا').length, 1);
  assert.equal(filterImpersonationOptions(options, '0912111').length, 1);
  assert.equal(filterImpersonationOptions(options, '').length, 2);
  assert.equal(getImpersonationGroupMeta('teacher').defaultPanel, 'teacher');
});
