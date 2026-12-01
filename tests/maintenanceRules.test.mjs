import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  mapMaintenanceFromRow,
  mapMaintenanceInputToPayload,
  mapMaintenanceToInsert,
  mapMaintenanceToUpdate,
} from '../src/types/maintenance.ts';
import {
  addDaysToIsoDate,
  addMonthsToIsoDate,
  calculateMaintenanceTotal,
  calculateMaintenanceItemTotal,
  convertLegacyMaintenanceItems,
  createLegacyMaintenanceCostItem,
  getMaintenanceErrorMessage,
  getUpcomingDashboardMaintenances,
  getVisibleDashboardMaintenances,
  isMaintenanceEmailDue,
  parseMaintenanceQuantity,
  removeEmptyMaintenanceCostItems,
  removeEmptyMaintenanceItems,
  sendThenMarkNotified,
  summarizeMaintenanceCostItems,
  summarizeMaintenanceItems,
  validateMaintenanceCostItems,
  validateMaintenanceItems,
} from '../supabase/functions/_shared/maintenanceRules.ts';

test('soma custos de peças, produtos e serviços em centavos', () => {
  assert.equal(calculateMaintenanceTotal(125.45, 20, 54.55), 200);
  assert.equal(calculateMaintenanceTotal(0, 0, 0), 0);
  assert.throws(() => calculateMaintenanceTotal(-1, 0, 0), RangeError);
  assert.throws(() => calculateMaintenanceTotal(Number.NaN, 0, 0), RangeError);
});

test('soma itens por categoria e remove linhas totalmente vazias', () => {
  const items = [
    { id: 'oil', description: 'Óleo do radiador', partsCost: 0, productsCost: 50, servicesCost: 10 },
    { id: 'filter', description: 'Filtro de óleo', partsCost: 0, productsCost: 100, servicesCost: 0 },
    { id: 'empty', description: '', partsCost: 0, productsCost: 0, servicesCost: 0 },
  ];
  assert.deepEqual(removeEmptyMaintenanceCostItems(items).map((item) => item.id), ['oil', 'filter']);
  assert.deepEqual(summarizeMaintenanceCostItems(items), {
    partsCost: 0,
    productsCost: 150,
    servicesCost: 10,
    totalCost: 160,
  });
  assert.throws(() => validateMaintenanceCostItems([
    { id: 'invalid', description: '', partsCost: 10, productsCost: 0, servicesCost: 0 },
  ]), RangeError);
  assert.throws(() => validateMaintenanceCostItems([
    { id: 'invalid', description: 'Peça', partsCost: -1, productsCost: 0, servicesCost: 0 },
  ]), RangeError);
});

test('representa custos legados sem duplicar ou perder valores ao detalhar', () => {
  const legacy = createLegacyMaintenanceCostItem(25, 75, 20);
  assert.deepEqual(legacy, [{
    id: 'legacy-maintenance-costs',
    description: 'Custos anteriores sem detalhamento',
    partsCost: 25,
    productsCost: 75,
    servicesCost: 20,
  }]);
  assert.equal(summarizeMaintenanceCostItems(legacy).totalCost, 120);
  assert.deepEqual(createLegacyMaintenanceCostItem(0, 0, 0), []);
});

test('converte quantidade decimal brasileira antes do cálculo do formulário', () => {
  assert.equal(parseMaintenanceQuantity('3,5'), 3.5);
  assert.equal(calculateMaintenanceItemTotal(parseMaintenanceQuantity('3,5'), 10), 35);
  assert.equal(Number.isNaN(parseMaintenanceQuantity('3,foo')), true);
});

test('calcula subtotais de itens unitários com quantidade decimal e agrega por tipo', () => {
  const items = [
    { id: 'service', description: 'Mão de obra', type: 'services', quantity: 3.5, unitPrice: 10 },
    { id: 'part', description: 'Filtro', type: 'parts', quantity: 2, unitPrice: 12.5 },
    { id: 'product', description: 'Óleo', type: 'products', quantity: 1, unitPrice: 45.9 },
  ];

  assert.equal(calculateMaintenanceItemTotal(3.5, 10), 35);
  assert.deepEqual(removeEmptyMaintenanceItems([
    { id: 'empty', description: '', type: 'parts', quantity: 1, unitPrice: 0 },
    ...items,
  ]).map((item) => item.id), ['service', 'part', 'product']);
  assert.deepEqual(summarizeMaintenanceItems(items), {
    partsCost: 25,
    productsCost: 45.9,
    servicesCost: 35,
    totalCost: 105.9,
  });
  assert.throws(() => calculateMaintenanceItemTotal(0, 10), RangeError);
  assert.throws(() => calculateMaintenanceItemTotal(1, Number.NaN), RangeError);
  assert.throws(() => calculateMaintenanceItemTotal(1e308, 1e308), RangeError);
  assert.throws(() => calculateMaintenanceTotal(1e308, 1e308, 0), RangeError);
  assert.throws(() => validateMaintenanceItems([
    { id: 'invalid', description: 'Serviço', type: 'services', quantity: 1.5, unitPrice: -1 },
  ]), RangeError);
});

test('converte cada custo legado positivo em item unitário sem duplicar agregados', () => {
  const items = convertLegacyMaintenanceItems([
    { id: 'labor', description: 'Revisão', parts_cost: 0, products_cost: 0, services_cost: 35 },
    { id: 'part', description: 'Filtro', parts_cost: 12, products_cost: 0, services_cost: 0 },
  ], { partsCost: 12, productsCost: 0, servicesCost: 35 });

  assert.deepEqual(items, [
    { id: 'labor-services', description: 'Revisão', type: 'services', quantity: 1, unitPrice: 35, totalPrice: 35 },
    { id: 'part-parts', description: 'Filtro', type: 'parts', quantity: 1, unitPrice: 12, totalPrice: 12 },
  ]);
  assert.equal(summarizeMaintenanceItems(items).totalCost, 47);
  assert.deepEqual(convertLegacyMaintenanceItems([], { partsCost: 0, productsCost: 20, servicesCost: 5 }), [
    { id: 'legacy-products', description: 'Custos anteriores sem detalhamento', type: 'products', quantity: 1, unitPrice: 20, totalPrice: 20 },
    { id: 'legacy-services', description: 'Custos anteriores sem detalhamento', type: 'services', quantity: 1, unitPrice: 5, totalPrice: 5 },
  ]);
});

test('mapeia vínculo de veículo e itens para a persistência sem duplicar custos legados', () => {
  const item = {
    id: 'service',
    description: 'Mão de obra',
    type: 'services',
    quantity: 3.5,
    unitPrice: 10,
    totalPrice: 35,
  };
  const input = {
    category: 'vehicle',
    maintenanceType: 'preventive',
    title: 'Revisão',
    reason: 'Manutenção programada',
    maintenanceDate: '2026-12-01',
    vehicleId: 'vehicle-1',
    items: [item],
    partsCost: 0,
    productsCost: 0,
    servicesCost: 35,
    totalCost: 35,
    hasWarranty: false,
    warrantyMonths: null,
    warrantyUntil: null,
    providerName: null,
    companyName: null,
    providerContact: null,
    isRecurring: false,
    recurrenceIntervalDays: null,
    nextMaintenanceDate: null,
    notifyNext: false,
    notifyDaysBefore: 7,
    showOnDashboard: false,
    notes: null,
  };

  const inserted = mapMaintenanceToInsert(input, 'user-1');
  assert.equal(inserted.vehicle_id, 'vehicle-1');
  assert.deepEqual(inserted.items, [{
    id: 'service',
    description: 'Mão de obra',
    item_type: 'services',
    quantity: 3.5,
    unit_price: 10,
    total_price: 35,
  }]);
  assert.deepEqual(inserted.cost_items, [{
    id: 'service',
    description: 'Mão de obra',
    parts_cost: 0,
    products_cost: 0,
    services_cost: 35,
  }]);
  assert.equal(mapMaintenanceToInsert({ ...input, vehicleId: null }, 'user-1').vehicle_id, null);
  assert.equal(mapMaintenanceToInsert({ ...input, category: 'residential' }, 'user-1').vehicle_id, null);
  const renewalPayload = mapMaintenanceInputToPayload(input);
  assert.equal(renewalPayload.vehicle_id, 'vehicle-1');
  assert.deepEqual(renewalPayload.items, inserted.items);
  assert.deepEqual(renewalPayload.cost_items, inserted.cost_items);
  assert.equal(renewalPayload.services_cost, 35);
  assert.equal(mapMaintenanceToUpdate({ vehicleId: 'vehicle-1' }).vehicle_id, 'vehicle-1');
  assert.equal(mapMaintenanceToUpdate({ ...input, category: 'residential' }).vehicle_id, null);
  assert.deepEqual(mapMaintenanceToUpdate({ items: [] }), {
    items: [],
    cost_items: [],
    parts_cost: 0,
    products_cost: 0,
    services_cost: 0,
    total_cost: 0,
  });
});

test('carrega linhas antigas em itens unitários sem perder os agregados ao editar', () => {
  const legacyRow = {
    id: 'maintenance-1',
    user_id: 'user-1',
    category: 'vehicle',
    maintenance_type: 'preventive',
    title: 'Revisão',
    reason: 'Troca de óleo',
    maintenance_date: '2026-12-01',
    vehicle_id: null,
    items: [],
    cost_items: [{
      id: 'legacy-row',
      description: 'Troca de óleo',
      parts_cost: 0,
      products_cost: 20,
      services_cost: 35,
    }],
    parts_cost: 0,
    products_cost: 20,
    services_cost: 35,
    total_cost: 55,
    has_warranty: false,
    warranty_months: null,
    warranty_until: null,
    provider_name: null,
    company_name: null,
    provider_contact: null,
    is_recurring: false,
    recurrence_interval_days: null,
    next_maintenance_date: null,
    notify_next: false,
    notify_days_before: 7,
    show_on_dashboard: false,
    email_notified_at: null,
    notes: null,
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
  };
  const loaded = mapMaintenanceFromRow(legacyRow);
  assert.deepEqual(loaded.items.map(({ type, quantity, unitPrice, totalPrice }) => ({
    type, quantity, unitPrice, totalPrice,
  })), [
    { type: 'products', quantity: 1, unitPrice: 20, totalPrice: 20 },
    { type: 'services', quantity: 1, unitPrice: 35, totalPrice: 35 },
  ]);
  const update = mapMaintenanceToUpdate({ ...loaded, items: loaded.items });
  assert.deepEqual(update.items, [
    { id: 'legacy-row-products', description: 'Troca de óleo', item_type: 'products', quantity: 1, unit_price: 20, total_price: 20 },
    { id: 'legacy-row-services', description: 'Troca de óleo', item_type: 'services', quantity: 1, unit_price: 35, total_price: 35 },
  ]);
  assert.deepEqual(update.cost_items, [
    { id: 'legacy-row-products', description: 'Troca de óleo', parts_cost: 0, products_cost: 20, services_cost: 0 },
    { id: 'legacy-row-services', description: 'Troca de óleo', parts_cost: 0, products_cost: 0, services_cost: 35 },
  ]);
  assert.equal(update.products_cost, 20);
  assert.equal(update.services_cost, 35);
  assert.equal(update.total_cost, 55);

  const reloaded = mapMaintenanceFromRow({
    ...legacyRow,
    items: [{
      id: 'service',
      description: 'Mão de obra',
      item_type: 'services',
      quantity: 3.5,
      unit_price: 10,
      total_price: 35,
    }],
    cost_items: [],
    products_cost: 0,
    services_cost: 35,
    total_cost: 35,
  });
  assert.deepEqual(reloaded.items, [{
    id: 'service',
    description: 'Mão de obra',
    type: 'services',
    quantity: 3.5,
    unitPrice: 10,
    totalPrice: 35,
  }]);
});

test('exibe mensagem detalhada de erro do Supabase', () => {
  assert.equal(getMaintenanceErrorMessage({ message: 'Falha ao persistir o registro' }), 'Falha ao persistir o registro');
  assert.equal(getMaintenanceErrorMessage(new Error('Falha ao carregar')), 'Falha ao carregar');
  assert.equal(getMaintenanceErrorMessage({ code: 'PGRST' }), 'Erro inesperado ao salvar.');
});

test('migration e script do Editor SQL preservam FK opcional e isolamento por usuário', () => {
  const migration = readFileSync(new URL(
    '../supabase/migrations/20261201160000_add_maintenance_vehicles_and_unit_costs.sql',
    import.meta.url,
  ), 'utf8');
  const editorScript = readFileSync(new URL(
    '../supabase/sql-editor/maintenance_vehicles_and_unit_costs.sql',
    import.meta.url,
  ), 'utf8');

  assert.match(migration, /ADD COLUMN IF NOT EXISTS vehicle_id UUID\s+REFERENCES public\.maintenance_vehicles\(id\) ON DELETE SET NULL/);
  assert.match(migration, /ADD COLUMN IF NOT EXISTS items JSONB NOT NULL DEFAULT '\[\]'::jsonb/);
  assert.match(migration, /item->>'item_type'/);
  assert.doesNotMatch(migration, /item->>'type'/);
  assert.match(migration, /COALESCE\(NULLIF\(legacy\.value->>'id', ''\), 'legacy-' \|\| legacy\.ordinality\) \|\| '-' \|\| item_type/);
  assert.ok(migration.indexOf('CREATE TRIGGER maintenances_set_totals_and_updated_at') < migration.indexOf('UPDATE public.maintenances'));
  assert.match(migration, /USING \(auth\.uid\(\) = user_id\)/);
  assert.match(migration, /WITH CHECK \(auth\.uid\(\) = user_id\)/);
  assert.match(migration, /IF NEW\.category <> 'vehicle' THEN\s+NEW\.vehicle_id := NULL/);
  assert.match(migration, /ELSIF TG_OP = 'UPDATE' AND NEW\.items IS DISTINCT FROM OLD\.items THEN\s+NEW\.parts_cost := 0/);
  assert.equal(editorScript.replace(/^-- SQL completo para execução manual no Editor SQL do Supabase\.\r?\n-- Não execute se esta migração já estiver aplicada; use o arquivo de migration como fonte de implantação\.\r?\n/, ''), migration);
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
