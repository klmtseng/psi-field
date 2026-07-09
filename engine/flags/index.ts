/**
 * engine/flags — Flag Manager
 *
 * Responsibilities (§6.2):
 * - Plant / remove flags on the active set
 * - Enforce mutex: when planting a flag, auto-remove any currently-active
 *   mutex partners in the same group. (Design decision: auto-remove rather
 *   than error, because the spec says "種下時自動移除同組 mutex 旗標或報錯，
 *   擇一" and auto-remove keeps the game flowing without crashing. Rationale
 *   is recorded here per the task requirement.)
 * - Query the active set
 */

import type { Flag } from "../types.js";

export class FlagManager {
  private active: Set<string>;
  private flagDefs: Map<string, Flag>;

  constructor(flagDefs: Flag[], initialFlags: string[] = []) {
    this.flagDefs = new Map(flagDefs.map(f => [f.id, f]));
    this.active = new Set(initialFlags);
  }

  /** Return a copy of all currently active flag ids. */
  getActive(): Set<string> {
    return new Set(this.active);
  }

  /** True if the flag is currently active. */
  isActive(flagId: string): boolean {
    return this.active.has(flagId);
  }

  /**
   * Plant a flag.
   * - Auto-removes any currently-active mutex partners (same-group, listed in
   *   flag.mutex or in the partner's mutex list targeting this flag).
   * - No-op if already active (idempotent).
   */
  plant(flagId: string): void {
    const def = this.flagDefs.get(flagId);
    if (!def) {
      // Unknown flag — plant anyway (validator should have caught this)
      this.active.add(flagId);
      return;
    }

    // Before planting, remove all mutex partners that are currently active.
    // We check both def.mutex and the reverse direction (partners that list this flag).
    for (const mutexId of def.mutex) {
      this.active.delete(mutexId);
    }
    // Also check reverse: any flag that lists flagId in its mutex
    for (const [otherId, otherDef] of this.flagDefs) {
      if (otherDef.mutex.includes(flagId) && this.active.has(otherId)) {
        this.active.delete(otherId);
      }
    }

    this.active.add(flagId);
  }

  /** Remove a flag. No-op if not active. */
  remove(flagId: string): void {
    this.active.delete(flagId);
  }

  /**
   * Apply a batch of plants then removes (from a choice's effects).
   * Plants are applied first (so mutex removal happens before removals).
   */
  applyChoiceFlags(plantsFlags: string[], removesFlags: string[]): void {
    for (const f of plantsFlags) this.plant(f);
    for (const f of removesFlags) this.remove(f);
  }
}
