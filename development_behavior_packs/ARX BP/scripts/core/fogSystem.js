// ARX fog subsystem: data-driven fog rules over the native Player.fogSettings stack (tag-scoped).
// Replaces the old per-tick `fog @s remove *` + `fog @s push` command chain that lived in core.js `fogs`.
// Core only delegates condition/tickSpeed/operations to this object; rules and logic live here as data.

import { world } from "@minecraft/server"
import { gDP } from "../arxLib/dp"
import { checkForItem } from "../items/checkForItem"
import { isDay } from "../arxLib/time"

/**
 * One fog rule: which fog definition to push and when it applies.
 * @typedef {Object} FogRule
 * @property {String} fogId - native fog definition id to push (e.g. 'arx:mine_fog')
 * @property {(p: import("@minecraft/server").Player) => Boolean} when - predicate; first match wins (top of stack)
 */

/**
 * Fog management object. Properties carry the subsystem data (tag, cadence, gate, rules);
 * `run` is the core hook (replaces the old `fogs.operations` body).
 */
export const fogSystem = {
    /** Tag scoping our fog stack entries (push/remove target). Only OUR entries are ever removed. */
    tag: 'arx',
    /** Core tick cadence (20 ticks); the `no_fog` countdown itself now lives in core's `decreaseDps` (DP). */
    tickSpeed: 20,
    /** Same gate the old core.js `fogs` block used (world DP `enableFogs`). */
    condition: () => gDP(world, 'enableFogs') !== false,
    /**
     * Ordered fog rules (priority = array order, first matching rule wins — same as the old `else if` chain).
     * Single source of truth for fog selection.
     * @type {FogRule[]}
     */
    rules: [
        {
            fogId: 'arx:mine_fog',
            when: p => p.location.y < 55
        },
        {
            fogId: 'arx:pnv_fog',
            when: p => p.hasTag('electrical_engineering_available') && checkForItem(p, 'helmet', 'arx:night_vision_device')
        },
        {
            fogId: 'arx:redglasses_fog',
            when: p => checkForItem(p, 'helmet', 'arx:glasses_red')
        },
        {
            fogId: 'arx:true_demon_fog',
            when: p => checkForItem(p, 'Legs', 'arx:amul_demon_essence')
        },
        {
            fogId: 'arx:overworld_night_fog',
            when: p => p.location.y > 54 && !isDay() && p.lightLevel < 6
        },
        {
            fogId: 'arx:overworld_night_bright_fog',
            when: p => p.location.y > 54 && !isDay() && p.lightLevel >= 6
        },
    ],

    /**
     * Pick the fog definition id for a player, or null when no fog should be active.
     * Reads only the player's own state; `no_fog` is a DP (counted down by core `decreaseDps`).
     * @param {import("@minecraft/server").Player} p
     * @returns {String|null} fog id to push, or null to clear our fog
     */
    resolve(p) {
        if (gDP(p, 'no_fog', 0) > 0) return 'minecraft:fog_default' // force-clear override (kept as a branch, not a rule)
        const rule = this.rules.find(r => r.when(p))
        return rule ? rule.fogId : null
    },

    /**
     * Core hook. Diff-driven over the real engine stack (getStack/getTags): touches only entries
     * tagged with `this.tag`, and only on change. Stable player => zero API calls; other packs'/vanilla
     * fogs are never removed (no untagged `remove`). `setStack` is intentionally unused.
     * The `no_fog` DP countdown is handled by core's `decreaseDps` block (not here).
     * @param {{players: import("@minecraft/server").Player[]}} data
     * @returns {void}
     */
    run(data) {
        for (const p of data.players) {
            const wanted = this.resolve(p)
            const fs = p.fogSettings
            const stack = fs.getStack()
            const tags = fs.getTags()
            const oursIdx = stack.findIndex((id, i) => tags[i] === this.tag)
            const oursId = oursIdx >= 0 ? stack[oursIdx] : null
            if (oursId === wanted && (wanted === null || oursIdx === stack.length - 1)) continue
            fs.remove(this.tag)
            if (wanted) fs.push(wanted, this.tag)
        }
    },
}