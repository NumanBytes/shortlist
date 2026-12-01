import { skillKey } from './skill.schema.js';

describe('skillKey', () => {
  it('ignores case, spaces and punctuation', () => {
    expect(skillKey('Node.js')).toBe(skillKey('NodeJS'));
    expect(skillKey('node js')).toBe('nodejs');
    expect(skillKey('React Native')).toBe(skillKey('react-native'));
  });

  it('keeps C, C++ and C# apart', () => {
    expect(new Set([skillKey('C'), skillKey('C++'), skillKey('C#')]).size).toBe(3);
  });
});
