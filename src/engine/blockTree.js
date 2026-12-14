/**
 * Immutable tree operations for Motamii's nested block stacks.
 * Supported child stacks include conditions, collision branches, repeat.body and event scripts.
 */

const CHILD_SLOTS = {
  condition: ["then", "else"],
  "if-sprite-touching": ["then", "else"],
  "if-sprite-grounded": ["then", "else"],
  "auth-require-user": ["then", "else"],
  repeat: ["body"],
  "event-key-down": ["body"],
  "event-key-up": ["body"],
  "event-click": ["body"],
  "event-double-click": ["body"],
  "event-pointer-down": ["body"],
  "event-pointer-up": ["body"],
  "event-scene-enter": ["body"],
  "event-sprite-enter": ["body"],
};

function containsId(block, id) {
  if (block.id === id) return true;
  return ["then", "else", "body"].some((slot) =>
    (block[slot] || []).some((child) => containsId(child, id)),
  );
}

function extractBlock(items, id) {
  const index = items.findIndex((block) => block.id === id);
  if (index >= 0) {
    const next = [...items];
    const [block] = next.splice(index, 1);
    return { items: next, moved: block };
  }

  let moved = null;
  const next = items.map((block) => {
    if (moved) return block;
    const updated = { ...block };
    for (const slot of ["then", "else", "body"]) {
      if (!Array.isArray(block[slot])) continue;
      const result = extractBlock(block[slot], id);
      if (result.moved) {
        updated[slot] = result.items;
        moved = result.moved;
        break;
      }
    }
    return moved ? updated : block;
  });
  return { items: next, moved };
}

function locateBlock(items, id, parentId = null, slot = null) {
  for (let index = 0; index < items.length; index += 1) {
    const block = items[index];
    if (block.id === id) return { parentId, slot, index };
    for (const childSlot of ["then", "else", "body"]) {
      const children = block[childSlot];
      if (!Array.isArray(children)) continue;
      const found = locateBlock(children, id, block.id, childSlot);
      if (found) return found;
    }
  }
  return null;
}

function insertBlock(items, block, index) {
  const next = [...items];
  const position = Number.isInteger(index)
    ? Math.max(0, Math.min(index, next.length))
    : next.length;
  next.splice(position, 0, block);
  return next;
}

/**
 * Move a block to the root stack or to a supported nested slot.
 * target: { parentId?: string|number|null, slot?: string, index?: number }
 * Returns the original tree when the move is invalid or a no-op.
 */
export function moveBlock(tree, sourceId, target = {}) {
  if (!Array.isArray(tree) || sourceId == null) return tree;
  const source = findBlock(tree, sourceId);
  if (!source) return tree;

  const parentId = target.parentId ?? null;
  const slot = target.slot ?? null;
  if (parentId != null) {
    const parent = findBlock(tree, parentId);
    if (!parent || !CHILD_SLOTS[parent.type]?.includes(slot)) return tree;
    if (containsId(source, parentId)) return tree;
  } else if (slot != null) {
    return tree;
  }

  const sourceLocation = locateBlock(tree, sourceId);
  const targetLocation = parentId == null
    ? { parentId: null, slot: null }
    : { parentId, slot };
  const sameStack = sourceLocation
    && sourceLocation.parentId === targetLocation.parentId
    && sourceLocation.slot === targetLocation.slot;
  const destinationIndex = Number.isInteger(target.index)
    ? target.index - (sameStack && sourceLocation.index < target.index ? 1 : 0)
    : target.index;

  const extracted = extractBlock(tree, sourceId);
  if (!extracted.moved) return tree;

  if (parentId == null) {
    const result = insertBlock(extracted.items, extracted.moved, destinationIndex);
    const sourceChainId = source.chainId || "main";
    const destinationStack = result.filter((block) => (block.chainId || "main") === sourceChainId);
    return validateChainConnections(destinationStack).valid ? result : tree;
  }

  let inserted = false;
  const insertIntoParent = (items) => items.map((block) => {
    if (block.id === parentId) {
      inserted = true;
      return {
        ...block,
        [slot]: insertBlock(block[slot] || [], extracted.moved, destinationIndex),
      };
    }
    const updated = { ...block };
    for (const childSlot of ["then", "else", "body"]) {
      if (Array.isArray(block[childSlot])) {
        updated[childSlot] = insertIntoParent(block[childSlot]);
      }
    }
    return updated;
  });
  const result = insertIntoParent(extracted.items);
  if (!inserted) return tree;
  const destinationParent = findBlock(result, parentId);
  const destinationStack = destinationParent?.[slot] || [];
  return validateChainConnections(destinationStack).valid ? result : tree;
}

function removeBlockIds(items, ids) {
  return (items || []).flatMap((block) => {
    if (ids.has(block.id)) return [];
    const updated = { ...block };
    for (const slot of ["then", "else", "body"]) {
      if (Array.isArray(block[slot])) updated[slot] = removeBlockIds(block[slot], ids);
    }
    return [updated];
  });
}

function replaceStackAtLocation(tree, parentId, slot, stack) {
  if (parentId == null) return stack;
  let replaced = false;
  const visit = (items) => items.map((block) => {
    if (block.id === parentId) {
      replaced = true;
      return { ...block, [slot]: stack };
    }
    const updated = { ...block };
    for (const childSlot of ["then", "else", "body"]) {
      if (Array.isArray(block[childSlot])) updated[childSlot] = visit(block[childSlot]);
    }
    return updated;
  });
  const result = visit(tree);
  return replaced ? result : tree;
}

/** Insert a new block immediately before or after a target in its actual stack. */
export function insertBlockRelativeToTarget(tree, block, targetId, position = "after", chainId = "main") {
  if (!Array.isArray(tree) || !block || targetId == null) return tree;
  const location = locateBlock(tree, targetId);
  if (!location) return tree;
  const siblings = location.parentId == null
    ? tree
    : findBlock(tree, location.parentId)?.[location.slot] || [];
  const targetIndex = siblings.findIndex((item) => item.id === targetId);
  if (targetIndex < 0) return tree;
  const destinationChainId = chainId || "main";
  const insertAt = targetIndex + (position === "after" ? 1 : 0);
  const inserted = location.parentId == null ? { ...block, chainId: destinationChainId } : block;
  const nextStack = [...siblings.slice(0, insertAt), inserted, ...siblings.slice(insertAt)];
  const validationStack = location.parentId == null
    ? nextStack.filter((item) => (item.chainId || "main") === destinationChainId)
    : nextStack;
  if (!validateChainConnections(validationStack).valid) return tree;
  return replaceStackAtLocation(tree, location.parentId, location.slot, nextStack);
}

/**
 * Move the selected block and the rest of its connected stack to a root or
 * nested stack. A nested stack is one contiguous sibling list; root columns
 * are identified by chainId and may be interleaved in the serialized array.
 *
 * target: { blockId, position, chainId } or { parentId, slot, index }.
 */
export function moveConnectedStackToTarget(tree, sourceId, target = {}) {
  if (!Array.isArray(tree) || sourceId == null) return tree;
  const sourceLocation = locateBlock(tree, sourceId);
  const sourceBlock = findBlock(tree, sourceId);
  if (!sourceLocation || !sourceBlock) return tree;

  const sourceSiblings = sourceLocation.parentId == null
    ? tree
    : findBlock(tree, sourceLocation.parentId)?.[sourceLocation.slot] || [];
  const sourceIndex = sourceLocation.index;
  const sourceChainId = sourceBlock.chainId || "main";
  const moving = sourceLocation.parentId == null
    ? sourceSiblings.slice(sourceIndex).filter((block) => (block.chainId || "main") === sourceChainId)
    : sourceSiblings.slice(sourceIndex);
  if (!moving.length) return tree;

  const movingIds = new Set(moving.map((block) => block.id));
  const destinationParentId = target.parentId ?? (target.blockId != null
    ? locateBlock(tree, target.blockId)?.parentId ?? null
    : null);
  const destinationSlot = target.slot ?? (target.blockId != null
    ? locateBlock(tree, target.blockId)?.slot ?? null
    : null);
  if (destinationParentId != null && moving.some((block) => containsId(block, destinationParentId))) return tree;
  if (target.blockId != null && movingIds.has(target.blockId)) return tree;
  if (destinationParentId != null) {
    const parent = findBlock(tree, destinationParentId);
    if (!parent || !CHILD_SLOTS[parent.type]?.includes(destinationSlot)) return tree;
  }

  const stripped = removeBlockIds(tree, movingIds);
  const destinationParent = destinationParentId == null ? null : findBlock(stripped, destinationParentId);
  if (destinationParentId != null && !destinationParent) return tree;
  let destinationStack = destinationParentId == null
    ? stripped
    : destinationParent?.[destinationSlot] || [];

  let insertionIndex = Number.isInteger(target.index)
    ? Math.max(0, Math.min(target.index, destinationStack.length))
    : destinationStack.length;
  if (target.blockId != null) {
    const targetLocation = locateBlock(stripped, target.blockId);
    if (!targetLocation
      || targetLocation.parentId !== destinationParentId
      || targetLocation.slot !== destinationSlot) return tree;
    insertionIndex = targetLocation.index + (target.position === "after" ? 1 : 0);
  }

  const destinationChainId = target.chainId || sourceChainId;
  const movedBlocks = destinationParentId == null
    ? moving.map((block) => ({ ...block, chainId: destinationChainId }))
    : moving;
  destinationStack = [
    ...destinationStack.slice(0, insertionIndex),
    ...movedBlocks,
    ...destinationStack.slice(insertionIndex),
  ];
  const validationStack = destinationParentId == null
    ? destinationStack.filter((block) => (block.chainId || "main") === destinationChainId)
    : destinationStack;
  if (!validateChainConnections(validationStack).valid) return tree;

  const result = replaceStackAtLocation(stripped, destinationParentId, destinationSlot, destinationStack);
  return result === stripped && destinationParentId != null ? tree : result;
}

/**
 * Move a block and assign its destination script column when it becomes a root block.
 * Nested blocks remain owned by their parent stack; root blocks keep their column identity.
 */
export function moveBlockToChain(tree, sourceId, target = {}) {
  const moved = moveBlock(tree, sourceId, target);
  if (moved === tree || target.parentId != null) return moved;
  const chainId = target.chainId || "main";
  let found = false;
  const next = moved.map((block) => {
    if (block.id !== sourceId) return block;
    found = true;
    return { ...block, chainId };
  });
  if (!found) return moved;
  const destination = next.filter((block) => (block.chainId || "main") === (chainId || "main"));
  return validateChainConnections(destination).valid ? next : tree;
}

export function findBlock(tree, id) {
  for (const block of tree || []) {
    if (block.id === id) return block;
    for (const slot of ["then", "else", "body"]) {
      const found = findBlock(block[slot] || [], id);
      if (found) return found;
    }
  }
  return null;
}

/** Reorder a root block without allowing it to jump into a neighboring script column. */
export function moveBlockWithinChain(tree, sourceId, direction) {
  if (!Array.isArray(tree)) return tree;
  const sourceIndex = tree.findIndex((block) => block.id === sourceId);
  if (sourceIndex < 0) return tree;
  const chainId = tree[sourceIndex].chainId || "main";
  const peers = tree.map((block, index) => ({ block, index })).filter(({ block }) => (block.chainId || "main") === chainId);
  const peerPosition = peers.findIndex(({ block }) => block.id === sourceId);
  const targetPeer = peers[Math.max(0, Math.min(peers.length - 1, peerPosition + Math.sign(direction)))];
  if (!targetPeer || targetPeer.block.id === sourceId) return tree;
  return moveBlock(tree, sourceId, { index: targetPeer.index + (direction > 0 ? 1 : 0) });
}


/** Insert a root block immediately before or after a target block. */
export function insertBlockRelativeToChain(tree, block, targetId, position = "after", chainId = "main") {
  if (!Array.isArray(tree) || !block || targetId == null) return tree;
  const targetIndex = tree.findIndex((item) => item.id === targetId);
  if (targetIndex < 0) return tree;
  const next = [...tree];
  next.splice(targetIndex + (position === "after" ? 1 : 0), 0, { ...block, chainId: chainId || "main" });
  const destination = next.filter((item) => (item.chainId || "main") === (chainId || "main"));
  return validateChainConnections(destination).valid ? next : tree;
}

/** Move a block to the root and place it immediately before or after a target block. */
export function moveBlockRelativeToChain(tree, sourceId, targetId, position = "after", chainId = "main") {
  if (!Array.isArray(tree) || sourceId == null || targetId == null || sourceId === targetId) return tree;
  if (!findBlock(tree, sourceId) || !findBlock(tree, targetId)) return tree;
  const extracted = extractBlock(tree, sourceId);
  if (!extracted.moved) return tree;
  const targetIndex = extracted.items.findIndex((item) => item.id === targetId);
  if (targetIndex < 0) return tree;
  const next = [...extracted.items];
  next.splice(targetIndex + (position === "after" ? 1 : 0), 0, { ...extracted.moved, chainId: chainId || "main" });
  const destination = next.filter((item) => (item.chainId || "main") === (chainId || "main"));
  return validateChainConnections(destination).valid ? next : tree;
}


/**
 * Describe the vertical puzzle connectors used by command stacks.
 * Event blocks are hats (top-only); reporters are value blocks and cannot
 * be placed in a command stack. Unknown block types remain commands for
 * backwards compatibility with existing projects.
 */
export function getBlockConnectionProfile(block) {
  const type = typeof block === "string" ? block : block?.type;
  if (!type) return { kind: "invalid", previous: false, next: false };
  if (type.startsWith("event-") || ["click", "load"].includes(type)) {
    return { kind: "hat", previous: false, next: true };
  }
  if (type === "variable" || type.startsWith("reporter-") || type.startsWith("value-")) {
    return { kind: "reporter", previous: false, next: false };
  }
  if (["stop-script", "stop-project", "return", "end-script"].includes(type)) {
    return { kind: "cap", previous: true, next: false };
  }
  return { kind: "command", previous: true, next: true };
}

/** True when two blocks can be joined vertically without breaking their connector types. */
export function canConnectBlocks(upperBlock, lowerBlock) {
  const upper = getBlockConnectionProfile(upperBlock);
  const lower = getBlockConnectionProfile(lowerBlock);
  return upper.next && lower.previous && upper.kind !== "reporter" && lower.kind !== "reporter";
}

/** Validate every adjacent pair in a vertical script column. */
export function validateChainConnections(blocks) {
  const items = (blocks || []).filter(Boolean);
  const errors = [];
  for (let index = 0; index < items.length; index += 1) {
    const profile = getBlockConnectionProfile(items[index]);
    if (profile.kind === "reporter") {
      errors.push({ index, blockId: items[index].id ?? null, reason: "reporter-in-command-stack" });
    }
    if (index > 0 && !canConnectBlocks(items[index - 1], items[index])) {
      errors.push({
        index,
        blockId: items[index].id ?? null,
        previousBlockId: items[index - 1].id ?? null,
        reason: "incompatible-connectors",
      });
    }
  }
  return { valid: errors.length === 0, errors };
}


/** Add a block to a supported nested control-flow socket when its stack remains valid. */
export function insertBlockIntoSlot(tree, parentId, slot, block) {
  if (!Array.isArray(tree) || parentId == null || !block) return tree;
  const parent = findBlock(tree, parentId);
  if (!parent || !CHILD_SLOTS[parent.type]?.includes(slot)) return tree;
  const nextBlock = { ...block };
  let inserted = false;
  const insert = (items) => items.map((item) => {
    if (item.id === parentId) {
      inserted = true;
      return { ...item, [slot]: [...(item[slot] || []), nextBlock] };
    }
    const updated = { ...item };
    for (const childSlot of ["then", "else", "body"]) {
      if (Array.isArray(item[childSlot])) updated[childSlot] = insert(item[childSlot]);
    }
    return updated;
  });
  const result = insert(tree);
  if (!inserted) return tree;
  return validateChainConnections(findBlock(result, parentId)?.[slot] || []).valid ? result : tree;
}


/**
 * Move a root block together with every block connected below it in the same
 * script column. Other columns keep their relative order and are not picked up.
 */
export function moveConnectedStackRelativeToChain(tree, sourceId, targetId, position = "after", chainId = "main") {
  if (!Array.isArray(tree) || sourceId == null || targetId == null || sourceId === targetId) return tree;
  const sourceIndex = tree.findIndex((item) => item.id === sourceId);
  if (sourceIndex < 0 || !findBlock(tree, targetId)) return tree;
  const sourceChain = tree[sourceIndex].chainId || "main";
  const moving = [];
  const remaining = [];
  let collecting = false;
  for (const item of tree) {
    if (item.id === sourceId) collecting = true;
    if (collecting && (item.chainId || "main") === sourceChain) moving.push(item);
    else remaining.push(item);
  }
  if (!moving.length || moving.some((item) => item.id === targetId)) return tree;
  const targetIndex = remaining.findIndex((item) => item.id === targetId);
  if (targetIndex < 0) return tree;
  const destinationChain = chainId || "main";
  const movedStack = moving.map((item) => ({ ...item, chainId: destinationChain }));
  const next = [...remaining];
  next.splice(targetIndex + (position === "after" ? 1 : 0), 0, ...movedStack);
  const destination = next.filter((item) => (item.chainId || "main") === destinationChain);
  return validateChainConnections(destination).valid ? next : tree;
}
