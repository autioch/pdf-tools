/**
 * Find a required element by `data-ref` inside `root`, checking its type.
 * Throws early (at mount time) if the markup and the script drift apart.
 */
export function ref<T extends Element>(
  root: ParentNode,
  name: string,
  type: abstract new () => T,
): T {
  const element = root.querySelector(`[data-ref="${name}"]`);
  if (!(element instanceof type)) {
    throw new Error(`Expected [data-ref="${name}"] to be a ${type.name}.`);
  }
  return element;
}

/** Clone the first element of a `<template>`. */
export function cloneTemplate<T extends Element>(
  template: HTMLTemplateElement,
  type: abstract new () => T,
): T {
  const node = template.content.firstElementChild?.cloneNode(true);
  if (!(node instanceof type)) {
    throw new Error(`Template root must be a ${type.name}.`);
  }
  return node;
}

/** Find a required `[data-slot]` element inside a cloned template. */
export function slot(root: ParentNode, name: string): HTMLElement {
  const element = root.querySelector(`[data-slot="${name}"]`);
  if (!(element instanceof HTMLElement)) {
    throw new Error(`Missing [data-slot="${name}"].`);
  }
  return element;
}
