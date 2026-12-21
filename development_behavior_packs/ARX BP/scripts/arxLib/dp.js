import { Block, BlockComponentTypes, Entity, ItemStack, Player, World } from "@minecraft/server"
import { str2obj, obj2str } from "./converters"

const specialDataTypePrefix = 'JSON$'

/**
 * Set Dynamic Property
 * Saves value to Dynamic Property with extended data types
 * @param {Entity | Block | ItemStack | World} object 
 * @param {string} DPName 
 * @param {*} value 
 */
export function sDP(object, DPName, value) {
    if (!object || !DPName) {
        console.warn(`Called sDP() without necessary vars`)
        return undefined
    }
    if (typeof value === 'string' && value.startsWith(specialDataTypePrefix)) {
        console.warn(`sDP(): cannot write a string that starts with ${specialDataTypePrefix}`)
        return undefined
    }
    // if (isNaN(value)) {
    //     console.warn(`sDP(): cannot write a NaN`)
    // }

    // Object
    if (value !== null && typeof value === 'object') {
        value = specialDataTypePrefix + obj2str(value)
    }

    // Block
    if (object instanceof Block) {
        const dpComp = object.getComponent(BlockComponentTypes.DynamicProperties)
        if (!dpComp?.isValid) return false
        dpComp.set(DPName, value)
    }
    else { // Non-block
        try {
            object.setDynamicProperty(DPName, value)
        }
        catch (error) {
            console.error(`An error occured while setting a DP ${DPName} with value ${value} to object ${object}`)
        }
    }

    return true
}

/** Increase Dyncamic Property
 * If you will try to increase non-existent DP, it will be set to the value that you are trying to add to this DP.
 * @param {Entity | Block | ItemStack | World} object 
 * @param {String} DPName 
 * @param {*} valueToIncrease 
 * @returns Result value of DP
 */
export function iDP(object, DPName, valueToIncrease = 1) {
    if (!object || !DPName) {
        console.warn(`Called iDP() without necessary vars`)
        return undefined
    }
    if (typeof valueToIncrease === 'object' || typeof valueToIncrease === 'function') {
        console.warn('iDP(): cannot use a function or an object as valueToIncrease')
        return undefined
    }

    // Get the current DP value
    const currentValue = gDP(object, DPName)

    // If DP is empty (minecraft returns undefined if DP is empty), set it to valueToIncrease
    if (currentValue === undefined) {
        sDP(object, DPName, valueToIncrease)
        return valueToIncrease
    }
    // If DP is a string
    else if (typeof currentValue === 'string') {
        const newVlaue = currentValue + String(valueToIncrease)
        sDP(object, DPName, newVlaue)
        return newVlaue
    }
    // If DP is a number
    else if (typeof currentValue === 'number') {
        if (typeof valueToIncrease !== 'number') {
            console.warn(`iDP(): cannot increase a number ${currentValue} by a non-number value <${valueToIncrease}> (type ${typeof valueToIncrease})`)
            return undefined
        }
        const newVlaue = currentValue + valueToIncrease
        sDP(object, DPName, newVlaue)
        return newVlaue
    }
    // If DP is an array
    else if (Array.isArray(currentValue)) {
        currentValue.push(valueToIncrease)
        sDP(object, DPName, currentValue)
        return currentValue
    }
    // Fallback (I don't see the way this code activates, but why not)
    else {
        console.warn('iDP(): cannot use this funcion with current values')
        return undefined
    }
}

/**
 * Get Dynamic Property
 * Supports arrays and objects
 * @param {Entity | Block | ItemStack | World} object 
 * @param {string} DPName 
 * @param {*} fallback - Fallback will be returned, if result = undefined
 * @returns {*}
 */
export function gDP(object, DPName, fallback = undefined) {
    // Check input
    if (!object || !DPName) {
        console.warn(`Called gDP() without necessary vars: object = ${object}, DPName = ${DPName}, fallback = ${fallback}`)
        return undefined
    }

    let value

    // Block
    if (object instanceof Block) {
        const dpComp = object.getComponent(BlockComponentTypes.DynamicProperties)
        if (!dpComp?.isValid) return null
        value = dpComp.get(DPName)
    }
    else { // Non-block
        value = object.getDynamicProperty(DPName)
    }

    // Deserialize if dp is an object
    if (typeof value === 'string' && value.startsWith(specialDataTypePrefix)) {
        try {
            const result = str2obj(value.slice(specialDataTypePrefix.length))
            value = result
        }
        // An error occured with this JSON var
        catch {
            console.warn(`gDP(): dp ${DPName} cannot be deserialized (value: ${value})`)
            // Reset it
            sDP(object, DPName, undefined)
            return undefined
        }
    }

    return value ?? fallback
}

export class DPManager {
    static clearOnRPDeath(player) {
        const dPs = player.getDynamicPropertyIds().filter(dp => !this.strongDPs.includes(dp))
        for (const dp of dPs) {
            player.sDP(dp, undefined)
        }
    }

    /* DP that won't be cleared after RP death */
    static strongDPs = [
        // Player statistics (permanent counters)
        'statistics:play_time_sec',
        'statistics:play_time_min',
        'statistics:play_time_h',
        'statistics:distance',
        'statistics:mobs_killed',
        'statistics:knockouts',
        'statistics:blocks_broken',
        'statistics:blocks_placed',
        'statistics:spells_cast',
        'statistics:mana_spent',
        // My rules
        'myRule:manaDisplayMode',
        'myRule:showAttackCDMode',
        'myRule:chatPrefixes',
        'myRule:canSeeServerSpeedInInfoBook',
        'myRule:devMode',
    ]
}