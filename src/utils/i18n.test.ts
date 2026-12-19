import test from 'node:test';
import assert from 'node:assert/strict';
import { formatString, parseStoredLang, STRINGS, t } from '../i18n';

test('every English string has a non-empty Punjabi translation', () => {
  for (const key of Object.keys(STRINGS.en) as Array<keyof typeof STRINGS.en>) {
    assert.ok(STRINGS.en[key].length > 0, `en.${key} empty`);
    assert.ok(STRINGS.pa[key].length > 0, `pa.${key} empty`);
  }
});

test('t and formatString fill placeholders', () => {
  assert.equal(t('en', 'all'), 'All');
  assert.equal(t('pa', 'all'), 'ਸਾਰੇ');
  assert.equal(
    formatString(t('en', 'songsCount'), { shown: 3, total: 250 }),
    '3 of 250 songs',
  );
  assert.equal(formatString('{missing} stays', {}), '{missing} stays');
});

test('parseStoredLang defaults to English', () => {
  assert.equal(parseStoredLang('pa'), 'pa');
  assert.equal(parseStoredLang('en'), 'en');
  assert.equal(parseStoredLang('fr'), 'en');
  assert.equal(parseStoredLang(null), 'en');
});
