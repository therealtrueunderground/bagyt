/** Build the same scene for the catalog, the Studio hand-off and scene insertion. */
import {
  part, joinError, template, train, limits, obstruction, ports, type Project, type Part,
} from "./lab-system-model.ts";
import {
  layoutFor, nodeType, validatePackage, PackageError,
  type CommunityLocale, type CommunityPackage,
} from "./community-schema.ts";

export function buildCommunityExample(manifest: CommunityPackage, id: number, locale: CommunityLocale): Project {
  const kit = validatePackage(manifest);
  const layout = layoutFor(kit);
  const project = template("empty", id, kit.title[locale]);
  project.parts = layout.nodes.map(({ref, col, row}, index) => {
    const kind = nodeType(kit.components, ref);
    const c = kit.components.find(x => x.componentId === ref);
    const extension = c ? {...c, packageId: kit.id, version: kit.version} : undefined;
    const node = part(kind, index + 1, col, row, extension);
    if (kind === "bin" && kit.id.startsWith("bagyt.")) node.name = index === 4 ? "A" : "B";
    return node;
  });
  for (const connection of layout.wires) {
    if (joinError(project, connection)) throw new PackageError("wires");
    project.wires.push({...connection});
  }
  if (project.parts.some(n => n.kind === "classifier")) project.model = train(project.samples);
  return project;
}

/** This does not mutate the target or replace its data, training set or program. */
export function placeCommunityExample(p: Project, example: Project): Project | null {
  if (!example.parts.length || example.parts.length + p.parts.length > limits.parts
    || p.wires.length + example.wires.length > 128) return null;
  const xs = example.parts.map(n => n.col);
  const zs = example.parts.map(n => n.row);
  const minX = Math.min(...xs), minZ = Math.min(...zs);
  const width = Math.max(...xs) - minX + 1;
  const depth = Math.max(...zs) - minZ + 1;
  const occupied = new Set(p.parts.map(n => n.col + ":" + n.row));
  const used = new Set(p.parts.map(n => n.id));
  const keys = new Map<number, number>();
  let nextId = 1;
  for (const node of example.parts) {
    if (keys.has(node.id)) return null;
    while (used.has(nextId)) nextId++;
    keys.set(node.id, nextId++);
  }
  for (let row = 0; row <= limits.rows - depth; row++) {
    for (let col = 0; col <= limits.columns - width; col++) {
      const added: Part[] = example.parts.map(n => ({
        ...n, id: keys.get(n.id)!, col: n.col - minX + col, row: n.row - minZ + row,
        kit: n.kit ? {...n.kit} : null,
      }));
      if (added.some(n => occupied.has(n.col + ":" + n.row))) continue;
      const target = {...p, parts: [...p.parts, ...added], wires: [...p.wires]};
      for (const {from, output, to, input} of example.wires) {
        const a = keys.get(from), b = keys.get(to);
        if (!a || !b) return null;
        const connection = {from: a, output, to: b, input};
        if (joinError(target, connection)) return null;
        target.wires.push(connection);
      }
      // A footprint is not free if placing it blocks a working item's path
      // or if an existing floor component crosses an inserted path.
      if (p.spatial) {
        const byId = new Map(target.parts.map(n => [n.id, n]));
        const blocks = target.wires.some(edge => {
          const a = byId.get(edge.from), b = byId.get(edge.to);
          if (!a || !b || ports[a.kind].output[edge.output] !== "item") return false;
          const existing = used.has(a.id);
          const old = existing ? p : example;
          const beforeA = existing ? a : example.parts.find(n=>keys.get(n.id)===a.id);
          const beforeB = existing ? b : example.parts.find(n=>keys.get(n.id)===b.id);
          return !!beforeA && !!beforeB && !obstruction(old,beforeA,beforeB) && !!obstruction(target,a,b);
        });
        if (blocks) continue;
      }
      return target;
    }
  }
  return null;
}
