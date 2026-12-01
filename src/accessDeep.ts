import { isMap, isArray, isPlainObject, isSet } from './is.js';
import { includes } from './util.js';

const getNthKey = (value: Map<any, any> | Set<any>, n: number): any => {
  if (n > value.size) throw new Error('index out of bounds');
  const keys = value.keys();
  while (n > 0) {
    keys.next();
    n--;
  }

  return keys.next().value;
};

function validatePath(path: (string | number)[]) {
  let suspicious = false;
  for (let i = 0; i < path.length; i++) {
    const key = path[i];
    if (key === '__proto__' || key === 'prototype' || key === 'constructor') {
      suspicious = true;
      break;
    }
  }

  if (!suspicious) {
    return;
  }

  if (includes(path, '__proto__')) {
    throw new Error('__proto__ is not allowed as a property');
  }
  if (includes(path, 'prototype')) {
    throw new Error('prototype is not allowed as a property');
  }
  if (includes(path, 'constructor')) {
    throw new Error('constructor is not allowed as a property');
  }
}

export const getDeep = (object: object, path: (string | number)[]): object => {
  validatePath(path);

  for (let i = 0; i < path.length; i++) {
    const key = path[i];
    if (isSet(object)) {
      object = getNthKey(object, +key);
    } else if (isMap(object)) {
      const row = +key;
      const type = +path[++i] === 0 ? 'key' : 'value';

      const keyOfRow = getNthKey(object, row);
      switch (type) {
        case 'key':
          object = keyOfRow;
          break;
        case 'value':
          object = object.get(keyOfRow);
          break;
      }
    } else {
      object = (object as any)[key];
    }
  }

  return object;
};

type Path = (string | number)[];

// Leaves the segments a write needs: the last key, or a Map's row and selector.
const walk = (parent: any, path: Path): [any, number] => {
  let i = 0;
  for (; i < path.length - 1; i++) {
    const key = path[i];

    if (isArray(parent)) {
      const index = +key;
      parent = parent[index];
    } else if (isPlainObject(parent)) {
      parent = parent[key];
    } else if (isSet(parent)) {
      const row = +key;
      parent = getNthKey(parent, row);
    } else if (isMap(parent)) {
      const isEnd = i === path.length - 2;
      if (isEnd) {
        break;
      }

      const row = +key;
      const type = +path[++i] === 0 ? 'key' : 'value';

      const keyOfRow = getNthKey(parent, row);
      switch (type) {
        case 'key':
          parent = keyOfRow;
          break;
        case 'value':
          parent = parent.get(keyOfRow);
          break;
      }
    }
  }

  return [parent, i];
};

export const walkDeep = (object: any, path: Path): [any, Path] => {
  validatePath(path);

  const [parent, rest] = walk(object, path);
  return [parent, path.slice(rest)];
};

export const setDeep = (
  object: any,
  path: Path,
  mapper: (v: any) => any
): any => {
  validatePath(path);

  if (path.length === 0) {
    return mapper(object);
  }

  const [parent] = walk(object, path);

  const lastKey = path[path.length - 1];

  if (isArray(parent)) {
    parent[+lastKey] = mapper(parent[+lastKey]);
  } else if (isPlainObject(parent)) {
    parent[lastKey] = mapper(parent[lastKey]);
  }

  if (isSet(parent)) {
    const index = +lastKey;
    const oldValue = getNthKey(parent, index);
    // An index that is not a whole number names an entry and replaces none (`values[index]`
    // below is no element), so converting the entry would only drop the result.
    const newValue =
      Number.isInteger(index) && index >= 0 ? mapper(oldValue) : oldValue;
    if (oldValue !== newValue) {
      const values = [...parent];
      values[index] = newValue;
      parent.clear();
      values.forEach(value => parent.add(value));
    }
  }

  if (isMap(parent)) {
    const row = +path[path.length - 2];
    const keyToRow = getNthKey(parent, row);

    const type = +lastKey === 0 ? 'key' : 'value';
    switch (type) {
      case 'key': {
        const newKey = mapper(keyToRow);
        if (newKey !== keyToRow) {
          const entries = [...parent];
          parent.clear();
          entries.forEach(([k, v]) =>
            parent.set(k === keyToRow ? newKey : k, v)
          );
        }
        break;
      }

      case 'value': {
        parent.set(keyToRow, mapper(parent.get(keyToRow)));
        break;
      }
    }
  }

  return object;
};
