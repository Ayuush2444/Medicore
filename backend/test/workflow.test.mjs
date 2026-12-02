import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canTransition } from '../src/workflow.mjs';
test('patients can cancel eligible appointments', () => assert.equal(canTransition('patient','confirmed','cancelled'), true));
test('patients cannot confirm appointments', () => assert.equal(canTransition('patient','requested','confirmed'), false));
test('front desk cannot mark a clinical encounter complete', () => assert.equal(canTransition('receptionist','in_progress','completed'), false));
test('clinicians can complete active appointments', () => assert.equal(canTransition('doctor','in_progress','completed'), true));
test('terminal states cannot reopen', () => assert.equal(canTransition('admin','cancelled','confirmed'), false));
test('workflow cannot skip check-in', () => assert.equal(canTransition('admin','confirmed','in_progress'), false));

