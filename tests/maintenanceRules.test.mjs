import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDaysToIsoDate,
  addMonthsToIsoDate,
  calculateMaintenanceTotal,
  getUpcomingDashboardMaintenances,
  getVisibleDashboardMaintenances,
  isMaintenanceEmailDue,
  sendThenMarkNotified,
} from '../supabase/functions/_shared/maintenanceRules.ts';

test('soma custos de peças, produtos e serviços em centavos', () => {
  assert.equal(calculateMaintenanceTotal(125.45, 20, 54.55), 200);
  assert.equal(calculateMaintenanceTotal(0, 0, 0), 0);
  assert.throws(() => calculateMaintenanceTotal(-1, 0, 0), RangeError);
  assert.throws(() => calculateMaintenanceTotal(Number.NaN, 0, 0), RangeError);
});

test('calcula recorrência em dias e prazo de garantia em meses sem transbordar o mês', () => {
  assert.equal(addDaysToIsoDate('2026-01-31', 30), '2026-03-02');
  assert.equal(addMonthsToIsoDate('2026-01-31', 1), '2026-02-28');
});

test('envia só quando a antecedência foi atingida e marca apenas após sucesso', async () => {
  assert.equal(isMaintenanceEmailDue('2026-12-10', 7, '2026-12-02'), false);
  assert.equal(isMaintenanceEmailDue('2026-12-10', 7, '2026-12-03'), true);
  assert.equal(isMaintenanceEmailDue('2026-11-20', 7, '2026-11-24'), true);

  const events = [];
  await sendThenMarkNotified(
    async () => { events.push('email'); },
    async () => { events.push('marked'); },
  );
  assert.deepEqual(events, ['email', 'marked']);

  await assert.rejects(() => sendThenMarkNotified(
    async () => { throw new Error('SMTP falhou'); },
    async () => { events.push('unexpected-mark'); },
  ));
  assert.deepEqual(events, ['email', 'marked']);
});

test('filtra alertas visíveis por status, prazo, dashboard e dispensa', () => {
  const records = [
    { id: 'late', isRecurring: true, nextMaintenanceDate: '2026-11-20', notifyDaysBefore: 7, showOnDashboard: true },
    { id: 'soon', isRecurring: true, nextMaintenanceDate: '2026-12-01', notifyDaysBefore: 7, showOnDashboard: true },
    { id: 'far', isRecurring: true, nextMaintenanceDate: '2026-12-20', notifyDaysBefore: 7, showOnDashboard: true },
    { id: 'hidden', isRecurring: true, nextMaintenanceDate: '2026-11-25', notifyDaysBefore: 7, showOnDashboard: false },
    { id: 'scheduled', isRecurring: false, nextMaintenanceDate: '2026-11-25', notifyDaysBefore: 7, showOnDashboard: true },
  ];
  const upcoming = getUpcomingDashboardMaintenances(records, '2026-11-24');
  assert.deepEqual(upcoming.map((item) => item.id), ['late', 'scheduled', 'soon']);
  assert.deepEqual(getVisibleDashboardMaintenances(upcoming, ['late']).map((item) => item.id), ['scheduled', 'soon']);
});
