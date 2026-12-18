import { describe, expect, test } from 'vitest';
import superjson from './index.js';
import { copy } from './util.js';

describe('copy', () => {
  test('skips __proto__ own keys without mutating the clone prototype', () => {
    const parsed = JSON.parse('{"a": 1, "__proto__": {"polluted": true}}');
    expect(Object.prototype.hasOwnProperty.call(parsed, '__proto__')).toBe(
      true
    );

    const cloned = copy(parsed);

    expect(cloned).toEqual({ a: 1 });
    expect(Object.getPrototypeOf(cloned)).toBe(Object.prototype);
    expect((cloned as { polluted?: unknown }).polluted).toBeUndefined();
    expect(Object.prototype.hasOwnProperty.call(cloned, '__proto__')).toBe(
      false
    );

    const deserialized = superjson.deserialize<{
      a: number;
      polluted?: unknown;
    }>({
      json: parsed,
    });
    expect(deserialized).toEqual({ a: 1 });
    expect(Object.getPrototypeOf(deserialized)).toBe(Object.prototype);
    expect(deserialized.polluted).toBeUndefined();
    expect(
      Object.prototype.hasOwnProperty.call(deserialized, '__proto__')
    ).toBe(false);
  });

  test('copies enumerable own symbol properties recursively and skips non-enumerable ones', () => {
    const enumSym = Symbol('enum');
    const hiddenSym = Symbol('hidden');
    const nested = [1, 2];
    const source: Record<symbol, unknown> = {
      [enumSym]: { nested },
    };
    Object.defineProperty(source, hiddenSym, {
      value: 'secret',
      enumerable: false,
    });

    const cloned = copy(source);

    expect(cloned).not.toBe(source);
    expect(Object.getOwnPropertySymbols(cloned)).toEqual([enumSym]);
    expect(cloned[enumSym]).toEqual({ nested: [1, 2] });
    expect(cloned[enumSym]).not.toBe(source[enumSym]);
    expect((cloned[enumSym] as { nested: number[] }).nested).not.toBe(nested);
    expect(cloned[hiddenSym]).toBeUndefined();
  });

  test('returns null and primitives unchanged', () => {
    expect(copy(null)).toBeNull();
    expect(copy(undefined)).toBeUndefined();
    expect(copy(42)).toBe(42);
    expect(copy('hello')).toBe('hello');
  });

  test('deep-clones untagged arrays', () => {
    const item = { a: 1 };
    const source = [item];
    const cloned = copy(source);

    expect(cloned).not.toBe(source);
    expect(cloned).toEqual([{ a: 1 }]);
    expect(cloned[0]).not.toBe(item);
  });

  test('returns null-prototype objects by reference', () => {
    const source = Object.assign(Object.create(null), { a: 1 });
    const cloned = copy(source);

    expect(cloned).toBe(source);
  });

  test('returns class instances without Symbol.toStringTag by reference', () => {
    class CustomValue {
      value = 42;
    }
    const instance = new CustomValue();
    expect(copy(instance)).toBe(instance);
  });

  test('returns objects with a custom Symbol.toStringTag by reference', () => {
    const taggedCustom = {
      a: 1,
      [Symbol.toStringTag]: 'Custom',
    };
    expect(copy(taggedCustom)).toBe(taggedCustom);
  });

  test('deep-clones objects tagged with Symbol.toStringTag "Object"', () => {
    const taggedObject = {
      nested: { ok: true },
      [Symbol.toStringTag]: 'Object',
    };
    const clonedTaggedObject = copy(taggedObject);

    expect(clonedTaggedObject).not.toBe(taggedObject);
    expect(clonedTaggedObject).toEqual({
      nested: { ok: true },
      [Symbol.toStringTag]: 'Object',
    });
    expect(clonedTaggedObject.nested).not.toBe(taggedObject.nested);
  });

  test('deep-clones arrays tagged with Symbol.toStringTag "Array"', () => {
    const taggedArray = [{ a: 1 }];
    Object.defineProperty(taggedArray, Symbol.toStringTag, {
      value: 'Array',
    });
    const clonedTaggedArray = copy(taggedArray);

    expect(clonedTaggedArray).not.toBe(taggedArray);
    expect(clonedTaggedArray).toEqual([{ a: 1 }]);
    expect(clonedTaggedArray[0]).not.toBe(taggedArray[0]);
  });
});
