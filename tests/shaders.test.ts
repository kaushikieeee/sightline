import { describe, expect, it } from 'vitest';
import * as Shaders from '../src/gl/shaders';

function hasBalancedDelimiters(src: string): boolean {
  let braces = 0;
  let parens = 0;
  for (const ch of src) {
    if (ch === '{') braces++;
    else if (ch === '}') braces--;
    else if (ch === '(') parens++;
    else if (ch === ')') parens--;
    if (braces < 0 || parens < 0) return false;
  }
  return braces === 0 && parens === 0;
}

describe('GLSL Shader Structural Integrity', () => {
  const entries = Object.entries(Shaders);

  it('exports all 14 pipeline vertex and fragment shaders with main() and balanced blocks', () => {
    expect(entries.length).toBe(14);
    for (const [name, src] of entries) {
      expect(src, `${name} must define void main()`).toContain('void main()');
      expect(hasBalancedDelimiters(src), `${name} must have balanced {} and ()`).toBe(true);
    }
  });
});
