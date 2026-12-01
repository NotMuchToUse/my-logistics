import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateMockWeightSummary, selectEffectiveMockWeightRule } from '../api/rate-calculator.mock.ts';
import { createRateCalculatorSchema } from '../schemas/rate-calculator.schema.ts';

const values = { originProvinceId: 1, originDistrictId: 1, destinationProvinceId: 2, destinationDistrictId: 2, actualWeightGram: 1000, lengthCm: 30, widthCm: 20, heightCm: 10, serviceTypeId: 1, valueAddedServiceIds: [] };

test('weight conversion follows confirmed mock divisor formula', () => {
  assert.deepEqual(calculateMockWeightSummary(values, { divisor: 5000 }), {
    actualWeightGram: 1000,
    volumetricWeightGram: 1200,
    chargeableWeightGram: 1200,
  });
});

test('actual weight and dimensions change the displayed summary', () => {
  assert.deepEqual(calculateMockWeightSummary({ ...values, actualWeightGram: 1500 }, { divisor: 5000 }), {
    actualWeightGram: 1500,
    volumetricWeightGram: 1200,
    chargeableWeightGram: 1500,
  });
  assert.equal(calculateMockWeightSummary({ ...values, heightCm: 20 }, { divisor: 5000 }).volumetricWeightGram, 2400);
});

test('invalid divisor, zero and non-finite weights are rejected', () => {
  assert.throws(() => calculateMockWeightSummary(values, { divisor: 0 }));
  assert.throws(() => calculateMockWeightSummary({ ...values, actualWeightGram: 0 }, { divisor: 5000 }));
  assert.throws(() => calculateMockWeightSummary({ ...values, lengthCm: -1 }, { divisor: 5000 }));
  assert.throws(() => calculateMockWeightSummary({ ...values, lengthCm: Infinity }, { divisor: 5000 }));
});

test('weight divisor is selected by service and effective date', () => {
  const rules = [
    { id: 1, service_type_id: 1, divisor: 5000, is_active: 1, effective_from: '2026-01-01', effective_to: '2026-06-30' },
    { id: 2, service_type_id: 1, divisor: 4000, is_active: 1, effective_from: '2026-07-01', effective_to: null },
    { id: 3, service_type_id: 1, divisor: 3000, is_active: 0, effective_from: '2026-01-01', effective_to: null },
    { id: 4, service_type_id: 2, divisor: 6000, is_active: 1, effective_from: '2026-01-01', effective_to: null },
  ];
  assert.equal(selectEffectiveMockWeightRule(rules, 1, '2026-04-01').divisor, 5000);
  assert.equal(selectEffectiveMockWeightRule(rules, 1, '2026-08-01').divisor, 4000);
  assert.equal(selectEffectiveMockWeightRule(rules, 2, '2026-08-01').divisor, 6000);
  assert.equal(selectEffectiveMockWeightRule(rules, 3, '2026-08-01'), undefined);
});

test('calculator schema rejects missing, zero, negative and non-integer values', () => {
  const provinces = [{ id: 1, is_active: 1 }, { id: 2, is_active: 1 }];
  const districts = [{ id: 11, province_id: 1, is_active: 1 }, { id: 22, province_id: 2, is_active: 1 }];
  const schema = createRateCalculatorSchema(provinces, districts);
  assert.equal(schema.safeParse({ ...values, actualWeightGram: '' }).success, false);
  assert.equal(schema.safeParse({ ...values, actualWeightGram: 0 }).success, false);
  assert.equal(schema.safeParse({ ...values, actualWeightGram: -1 }).success, false);
  assert.equal(schema.safeParse({ ...values, lengthCm: Infinity }).success, false);
  assert.equal(schema.safeParse({ ...values, serviceTypeId: 1.5 }).success, false);
  assert.equal(schema.safeParse({ ...values, originDistrictId: 22 }).success, false);
  assert.equal(schema.safeParse({ ...values, originProvinceId: 1, originDistrictId: 11, destinationProvinceId: 2, destinationDistrictId: 22 }).success, true);
});
