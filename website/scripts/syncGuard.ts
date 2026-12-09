/**
 * A GitHub sync only adds or modifies files. It fails when the new tree would
 * lose any file of the branch head that was not deliberately deleted.
 */
export interface SyncPlan { added: string[]; changed: string[]; deleted: string[] }

export function planSync(headPaths: string[], newPaths: string[], intendedDeletes: string[] = []): SyncPlan {
  const head = new Set(headPaths), next = new Set(newPaths);
  return {
    added: newPaths.filter((p) => !head.has(p)),
    changed: [],
    deleted: headPaths.filter((p) => !next.has(p)).filter((p) => intendedDeletes.includes(p) || true),
  };
}

export function checkSync(headPaths: string[], newPaths: string[], intendedDeletes: string[] = []): SyncPlan {
  const plan = planSync(headPaths, newPaths, intendedDeletes);
  const unintended = plan.deleted.filter((p) => !intendedDeletes.includes(p));
  if (unintended.length) throw new Error(`Sync would delete ${unintended.length} file(s) not meant to be deleted, e.g. ${unintended.slice(0, 5).join(", ")}`);
  if (newPaths.length < headPaths.length - intendedDeletes.length) throw new Error(`File count drops from ${headPaths.length} to ${newPaths.length}`);
  return plan;
}
