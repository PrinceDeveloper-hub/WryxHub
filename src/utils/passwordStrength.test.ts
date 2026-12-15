import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MIN_PASSWORD_LENGTH,
  passwordCharacterClasses,
  passwordStrength,
} from './passwordStrength';

test('the minimum matches the Clerk instance rule', () => {
  assert.equal(MIN_PASSWORD_LENGTH, 8);
});

test('short passwords score zero and report the minimum', () => {
  const empty = passwordStrength('');
  assert.equal(empty.score, 0);
  assert.equal(empty.label, 'Too short');
  assert.equal(empty.meetsMinimum, false);
  assert.deepEqual(empty.suggestions, ['Use at least 8 characters.']);

  const short = passwordStrength('abc');
  assert.equal(short.score, 0);
  assert.equal(short.meetsMinimum, false);
  assert.deepEqual(short.suggestions, ['Add 5 more characters.']);
});

test('minimum length is enough to leave the "too short" band', () => {
  const eightLower = passwordStrength('abcdefgh');
  assert.equal(eightLower.score, 1);
  assert.equal(eightLower.label, 'Weak');
  assert.equal(eightLower.meetsMinimum, true);
});

test('a number lifts an eight character password to fair', () => {
  const result = passwordStrength('abcdefg1');
  assert.equal(result.score, 2);
  assert.equal(result.label, 'Fair');
});

test('long mixed passwords reach strong', () => {
  const result = passwordStrength('WryxHub2026!');
  assert.equal(result.score, 4);
  assert.equal(result.label, 'Strong');
  assert.equal(result.percent, 100);
  assert.deepEqual(result.suggestions, []);
});

test('common passwords are capped at weak', () => {
  const result = passwordStrength('password');
  assert.equal(result.score, 1);
  assert.equal(result.label, 'Weak');
  assert.ok(result.suggestions.some((tip) => tip.includes('common')));
});

test('repeated characters are capped at weak', () => {
  const result = passwordStrength('aaaaaaaaaaaa');
  assert.equal(result.score, 1);
  assert.ok(result.suggestions.some((tip) => tip.includes('repeating')));
});

test('sequential runs are capped at fair', () => {
  const result = passwordStrength('abcdefgh1234');
  assert.equal(result.score, 2);
  assert.ok(result.suggestions.some((tip) => tip.includes('runs')));
});

test('character classes are counted independently', () => {
  assert.equal(passwordCharacterClasses('hello'), 1);
  assert.equal(passwordCharacterClasses('Hello'), 2);
  assert.equal(passwordCharacterClasses('Hello1'), 3);
  assert.equal(passwordCharacterClasses('Hello1!'), 4);
  assert.equal(passwordCharacterClasses(''), 0);
});

test('suggestions never exceed two tips', () => {
  const result = passwordStrength('passwordpassword');
  assert.ok(result.suggestions.length <= 2);
});
