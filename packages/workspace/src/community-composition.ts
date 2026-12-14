/** Operations on a draft never mutate an installed package. */
import {
  asAssembly, layoutFor, MAX_ASSEMBLY_NODES, MAX_ASSEMBLY_WIRES, nodeType, PACKAGE_PORTS,
  validateLayout, type CommunityPackage, type ComponentPreset, type KitLayout,
} from "./community-schema.ts";

export function appendNode(layout: KitLayout, ref: string): KitLayout | null {
  if (layout.nodes.length >= MAX_ASSEMBLY_NODES) return null;
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 10; col++) {
      if (!layout.nodes.some(n => n.col === col && n.row === row)) {
        return {...layout, nodes: [...layout.nodes, {ref, row, col}]};
      }
    }
  }
  return null;
}

/** The layout uses one-based IDs. Reindex both endpoints and drop edges to removed nodes. */
export function withoutNodes(layout: KitLayout, remove: ReadonlySet<number>): KitLayout {
  const indices = new Map<number, number>();
  const nodes = layout.nodes.filter((_, i) => {
    if (remove.has(i + 1)) return false;
    indices.set(i + 1, indices.size + 1);
    return true;
  });
  const wires: KitLayout["wires"] = [];
  for (const edge of layout.wires) {
    const from = indices.get(edge.from), to = indices.get(edge.to);
    if (from && to) wires.push({...edge, from, to});
  }
  return {nodes, wires};
}

export function referencedNodes(layout: KitLayout, componentId: string) {
  return new Set(layout.nodes.flatMap((n, i) => n.ref === componentId ? [i + 1] : []));
}

export function hasConnections(layout: KitLayout, ids: ReadonlySet<number>): boolean {
  return layout.wires.some(w => ids.has(w.from) || ids.has(w.to));
}

export function removePreset(kit: CommunityPackage, selected: number): CommunityPackage | null {
  const removed = kit.components[selected];
  if (!removed || kit.components.length === 1) return null;
  const components = kit.components.filter((_, i) => i !== selected);
  const layout = layoutFor(kit);
  const next = withoutNodes(layout, referencedNodes(layout, removed.componentId));
  const valid = next.nodes.some(n => !n.ref.startsWith("@")) ? next : appendNode(next, components[0]!.componentId);
  if (!valid) return null;
  return asAssembly({...kit, components, title: components.length === 1 ? {...components[0]!.title} : kit.title}, valid);
}

export function targetsFor(layout: KitLayout, components: ComponentPreset[], from: number, output: string) {
  const result: KitLayout["wires"] = [];
  if (layout.wires.length >= MAX_ASSEMBLY_WIRES) return result;
  const source = layout.nodes[from - 1];
  if (!source) return result;
  const signal = PACKAGE_PORTS[nodeType(components, source.ref)].output[output];
  if (!signal) return result;
  for (const [i, node] of layout.nodes.entries()) {
    if (i + 1 === from) continue;
    const inputPorts = PACKAGE_PORTS[nodeType(components, node.ref)].input;
    for (const [input, type] of Object.entries(inputPorts)) {
      if (type !== signal) continue;
      const edge = {from, output, to: i + 1, input};
      // The same validator guards editor choices, drag-and-drop and imported files.
      try {
        validateLayout({...layout, wires: [...layout.wires, edge]}, components);
        result.push(edge);
      } catch { /* occupied unary input, consumed output, or disallowed feedback */ }
    }
  }
  return result;
}
