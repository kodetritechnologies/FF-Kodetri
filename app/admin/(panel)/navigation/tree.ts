// Pure helpers for the menu tree in the navigation builder. Items are addressed by a path of
// indexes: [1, 0] is the first child of the second top-level item.

export interface TreeItem {
  id: string;
  text: string;
  slug: string;
  type: "page" | "category" | "custom";
  link: string;
  icon: string;
  children: TreeItem[];
}

export type Path = number[];

const clone = (tree: TreeItem[]): TreeItem[] => tree.map((item) => ({ ...item, children: clone(item.children) }));

function listAt(tree: TreeItem[], parent: Path): TreeItem[] {
  let list = tree;
  for (const index of parent) list = list[index].children;
  return list;
}

export function getItem(tree: TreeItem[], path: Path): TreeItem {
  return listAt(tree, path.slice(0, -1))[path[path.length - 1]];
}

/** Levels in this item's own subtree: 1 for an item without children. */
export function height(item: TreeItem): number {
  return 1 + Math.max(0, ...item.children.map(height));
}

export function removeAt(tree: TreeItem[], path: Path): TreeItem[] {
  const next = clone(tree);
  listAt(next, path.slice(0, -1)).splice(path[path.length - 1], 1);
  return next;
}

export function updateAt(tree: TreeItem[], path: Path, change: Partial<TreeItem>): TreeItem[] {
  const next = clone(tree);
  Object.assign(getItem(next, path), change);
  return next;
}

const isInside = (path: Path, ancestor: Path) => ancestor.every((value, index) => path[index] === value);

/**
 * Moves the item at `from` so it becomes a sibling just before `to`, or the last child of `to`.
 * Returns null when the move is not allowed (into itself, or deeper than `maxDepth`).
 */
export function moveItem(tree: TreeItem[], from: Path, to: Path, mode: "before" | "child", maxDepth: number): TreeItem[] | null {
  if (isInside(to, from)) return null;
  const item = getItem(tree, from);
  const newDepth = mode === "child" ? to.length + 1 : to.length;
  if (newDepth + height(item) - 1 > maxDepth) return null;

  const next = clone(tree);
  const moving = getItem(next, from);
  const target = getItem(next, to);
  listAt(next, from.slice(0, -1)).splice(from[from.length - 1], 1);

  if (mode === "child") {
    target.children.push(moving);
    return next;
  }
  // The target may have shifted after the removal, so find it again by identity.
  const place = (list: TreeItem[]): boolean => {
    const index = list.indexOf(target);
    if (index >= 0) {
      list.splice(index, 0, moving);
      return true;
    }
    return list.some((entry) => place(entry.children));
  };
  return place(next) ? next : null;
}

/** Keyboard-friendly moves: up/down among siblings, in (under the item above), out (one level up). */
export function nudge(tree: TreeItem[], path: Path, direction: "up" | "down" | "in" | "out", maxDepth: number): TreeItem[] | null {
  const next = clone(tree);
  const parentPath = path.slice(0, -1);
  const siblings = listAt(next, parentPath);
  const index = path[path.length - 1];
  const item = siblings[index];

  if (direction === "up" || direction === "down") {
    const target = direction === "up" ? index - 1 : index + 1;
    if (target < 0 || target >= siblings.length) return null;
    siblings.splice(index, 1);
    siblings.splice(target, 0, item);
    return next;
  }
  if (direction === "in") {
    if (index === 0 || path.length + height(item) > maxDepth) return null;
    siblings.splice(index, 1);
    siblings[index - 1].children.push(item);
    return next;
  }
  if (parentPath.length === 0) return null;
  const grand = listAt(next, parentPath.slice(0, -1));
  siblings.splice(index, 1);
  grand.splice(parentPath[parentPath.length - 1] + 1, 0, item);
  return next;
}
