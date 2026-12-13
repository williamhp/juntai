import assert from 'node:assert/strict';
import test from 'node:test';
import { formatPublicationDate } from './feedDate.js';

test('publication date displays both date and time in Brazilian format', () => {
  assert.match(
    formatPublicationDate('2026-12-12T23:00:00.000Z'),
    /^\d{2}\/\d{2}\/\d{4}, \d{2}:\d{2}$/,
  );
});

test('invalid publication timestamps are clearly identified', () => {
  assert.equal(formatPublicationDate('not-a-date'), 'Data de publicação indisponível');
});
