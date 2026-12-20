import { EntityComponentTypes, EquipmentSlot, ItemStack } from "@minecraft/server";
import { Cache } from '../arxLib/cache'
const equippableCache = new Cache()

const singleSlotsMap = {
    helmet: EquipmentSlot.Head,
    chest: EquipmentSlot.Chest,
    legs: EquipmentSlot.Legs,
    feet: EquipmentSlot.Feet,
    mainhand: EquipmentSlot.Mainhand,
    offhand: EquipmentSlot.Offhand
}

/**
 * @typedef { 'helmet' | 'chest' | 'legs' | 'feet' | 'mainhand' | 'offhand' | 'equipment' | 'inventory' | 'all'  } GetItemSlot
 */

/**
 * @param {import("@minecraft/server").Player} player
 * @param {GetItemSlot} strSlot - Slot name, case-insensitive. Same set of slots as checkForItem
 * @returns {ItemStack | ItemStack[]}
 */
export function getItem(player, strSlot) {
    const slot = strSlot.toLowerCase()
    const equippable = equippableCache.get(player, () => player.getComponent(EntityComponentTypes.Equippable))
    // const equippable = player.getComponent(EntityComponentTypes.Equippable)
    if (!equippable?.isValid) {
        equippableCache.delete(player)
        return
    }

    if (slot in singleSlotsMap) return equippable.getEquipment(singleSlotsMap[slot]);

    else if (slot === 'equipment') {
        return Object.values(singleSlotsMap).map(s => equippable.getEquipment(s)).filter(item => item !== undefined);
    }

    else if (slot === 'inventory') {
        const container = player.getComponent("minecraft:inventory")?.container;
        if (!container) return [];
        const items = [];
        for (let i = 0; i < container.size; i++) {
            const item = container.getItem(i);
            if (item) items.push(item);
        }
        return items;
    }

    else if (slot === 'all') {
        const result = getItem(player, 'inventory')

        const offhandItem = getItem(player, 'offhand')
        if (offhandItem) result.push(offhandItem)

        const helmet = getItem(player, 'helmet')
        if (helmet) result.push(helmet)

        const chestplate = getItem(player, 'chest')
        if (chestplate) result.push(chestplate)

        const amulet = getItem(player, 'legs')
        if (amulet) result.push(amulet)

        const ring = getItem(player, 'feet')
        if (ring) result.push(ring)

        return result
    }

    console.error('getItem(): unknown slot provided: ' + slot)

    return undefined
}