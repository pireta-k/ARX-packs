import { getItem } from "./getItem";

/**
 * Checks whether the player has a specific item in the given slot (or set of slots), delegating the lookup to getItem
 * @param {import("@minecraft/server").Player} player - The player to check
 * @param {string} strSlot - Slot name, case-insensitive. Accepts the same slots as getItem: helmet, chest, legs, feet, mainhand, offhand, equipment, inventory, all
 * @param {string} [itemId] - Item type ID to look for; if undefined, returns true when the slot is empty
 * @returns {boolean} Whether the item was found in the requested slot(s)
 */
export function checkForItem(player, strSlot, itemId) {
    if (!strSlot) return false
    const slot = strSlot.toLowerCase();

    const result = getItem(player, slot);
    // 'all', 'equipment' and 'inventory' return arrays, single slots return an item or undefined
    if (Array.isArray(result)) return result.some(item => item?.typeId === itemId);

    return result?.typeId === itemId;
}