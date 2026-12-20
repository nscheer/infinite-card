import { describe, expect, it } from 'vitest';
import { contrastColor, layoutText, snap, type CardText } from './text';

// Every character is half as wide as the font size.
const measure = (line: string, size: number) => line.length * size * 0.5;
const text = (changes: Partial<CardText>): CardText => ({
  text: 'Hello', font: 'plain', size: 0.1, color: '#ffffff', halo: true, x: 0.5, y: 0.5, ...changes,
});

describe('layoutText', () => {
  it('keeps the chosen size and position if the text fits', () => {
    expect(layoutText(text({ x: 0.4, y: 0.3 }), measure)).toMatchObject({ lines: ['Hello'], size: 0.1, x: 0.4, y: 0.3 });
  });

  it('keeps line breaks and empty lines, and wraps long lines', () => {
    expect(layoutText(text({ text: 'Happy\n\nBirthday\n' }), measure).lines).toEqual(['Happy', '', 'Birthday']);
    expect(layoutText(text({ text: 'All the best for your birthday' }), measure).lines).toEqual(['All the best for', 'your birthday']);
  });

  it.each([
    ['a long word', 'Donaudampfschifffahrtsgesellschaft'],
    ['many lines', Array(20).fill('line').join('\n')],
  ])('makes %s smaller until it fits, and keeps it inside the square', (_name, content) => {
    for (const [x, y] of [[0, 0], [1, 1], [0.5, 0.5]]) {
      const box = layoutText(text({ text: content, size: 0.3, x, y }), measure);
      expect(box.size).toBeLessThan(0.3);
      expect(box.x - box.width / 2).toBeGreaterThanOrEqual(0.0399);
      expect(box.x + box.width / 2).toBeLessThanOrEqual(0.9601);
      expect(box.y - box.height / 2).toBeGreaterThanOrEqual(0.0399);
      expect(box.y + box.height / 2).toBeLessThanOrEqual(0.9601);
    }
  });
});

it('snaps to the middle only when close to it', () => {
  expect(snap(0.51)).toBe(0.5);
  expect(snap(0.46)).toBe(0.46);
});

it('picks the colour that stands out', () => {
  expect(contrastColor('#ffffff')).toBe('#000000');
  expect(contrastColor('#f7d060')).toBe('#000000');
  expect(contrastColor('#c8373f')).toBe('#ffffff');
  expect(contrastColor('#222222')).toBe('#ffffff');
});
