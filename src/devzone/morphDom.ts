/**
 * Minimal, dependency-free DOM morphing helper so Rust WebAssembly
 * re-renders patch live DOM nodes in place while preserving input focus,
 * cursor position, and scroll state.
 */
export function morphChildren(parent: Element, nextParent: Element): void {
  const existingNodes = Array.from(parent.childNodes);
  const nextNodes = Array.from(nextParent.childNodes);

  const maxLen = Math.max(existingNodes.length, nextNodes.length);
  for (let i = 0; i < maxLen; i++) {
    const existing = existingNodes[i];
    const next = nextNodes[i];

    if (!existing && next) {
      parent.appendChild(next.cloneNode(true));
    } else if (existing && !next) {
      parent.removeChild(existing);
    } else if (existing && next) {
      morphNode(existing, next);
    }
  }
}

function morphNode(existing: ChildNode, next: ChildNode): void {
  if (existing.nodeType !== next.nodeType) {
    existing.replaceWith(next.cloneNode(true));
    return;
  }

  if (existing.nodeType === Node.TEXT_NODE) {
    if (existing.textContent !== next.textContent) {
      existing.textContent = next.textContent;
    }
    return;
  }

  if (existing.nodeType !== Node.ELEMENT_NODE) {
    return;
  }

  const existingEl = existing as Element;
  const nextEl = next as Element;

  if (existingEl.tagName !== nextEl.tagName) {
    existingEl.replaceWith(nextEl.cloneNode(true));
    return;
  }

  const existingKey = existingEl.getAttribute('data-key');
  const nextKey = nextEl.getAttribute('data-key');
  if (existingKey !== nextKey) {
    existingEl.replaceWith(nextEl.cloneNode(true));
    return;
  }

  syncAttributes(existingEl, nextEl);

  if (existingEl instanceof HTMLInputElement && nextEl instanceof HTMLInputElement) {
    const nextVal = nextEl.getAttribute('value') ?? '';
    if (existingEl.value !== nextVal) {
      existingEl.value = nextVal;
    }
    existingEl.disabled = nextEl.disabled;
    return;
  }

  if (existingEl instanceof HTMLTextAreaElement && nextEl instanceof HTMLTextAreaElement) {
    const nextVal = nextEl.textContent ?? '';
    if (existingEl.value !== nextVal) {
      existingEl.value = nextVal;
    }
    existingEl.disabled = nextEl.disabled;
    return;
  }

  if (existingEl instanceof HTMLSelectElement && nextEl instanceof HTMLSelectElement) {
    morphChildren(existingEl, nextEl);
    const selectedOption = nextEl.querySelector('option[selected]') as HTMLOptionElement | null;
    if (selectedOption && existingEl.value !== selectedOption.value) {
      existingEl.value = selectedOption.value;
    }
    return;
  }

  morphChildren(existingEl, nextEl);
}

function syncAttributes(existingEl: Element, nextEl: Element): void {
  for (const attr of Array.from(existingEl.attributes)) {
    if (!nextEl.hasAttribute(attr.name)) {
      existingEl.removeAttribute(attr.name);
    }
  }
  for (const attr of Array.from(nextEl.attributes)) {
    if (existingEl.getAttribute(attr.name) !== attr.value) {
      existingEl.setAttribute(attr.name, attr.value);
    }
  }
}
