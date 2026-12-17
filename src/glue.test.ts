import { describe, expect, it } from 'vitest';
import { wrapText } from './glue';

// One unit per character keeps the expected wrapping easy to follow.
const measure = (s: string) => s.length;

describe('wrapText', () => {
  it('wraps at word boundaries', () => {
    expect(wrapText('Add glue and fold down', 12, 1, measure)).toEqual(['Add glue and', 'fold down']);
  });

  it('starts a new line at every newline', () => {
    expect(wrapText('One two.\nThree four.', 100, 1, measure)).toEqual(['One two.', 'Three four.']);
  });
});
