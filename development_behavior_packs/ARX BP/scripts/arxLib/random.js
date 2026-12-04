/**
 * @typedef WeightItem
 * @prop {any} item
 * @prop {number} weight
 */

export const random = {
    /**
     * Get a random value. Seed is optional
     * @param {number} [seed]
     * @returns {number}
     */
    random: (seed = undefined) => {
        if (seed === undefined) return Math.random()
        else return random.fromSeed(seed)
    },

    /**
     * Get a random 0 - 1 value from a seed. 
     * @param {number} seed 
     * @returns {number}
     */
    fromSeed(seed) {
        let t = seed + 0x6D2B79F5;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },

    /**
     * Get an integer between two numbers (inclusive)
     * @param {number} num1
     * @param {number} num2
     * @param {number} [seed]
     */
    int(num1, num2, seed = undefined) {
        const min = Math.ceil(Math.min(num1, num2))
        const max = Math.floor(Math.max(num1, num2))
        const diff = max - min
        if (diff < 1) return min
        return Math.floor(this.random(seed) * (diff + 1) + min)
    },
    /**
     * Choose one element from an array
     * @template T
     * @param {T[]} array 
     * @param {number} [seed]
     * @returns {T}
     */
    choice(array, seed = undefined) {
        const len = array.length
        if (len === 0) return undefined
        const index = Math.floor(this.random(seed) * len)
        return array[index]
    },

    /**
     * Get a randomized bool via percent
     * @param {number} percentValue 
     * @param {number} seed 
     * @returns {boolean}
     */
    percent(percentValue, seed = undefined) {
        if (percentValue >= 100) return true
        if (percentValue <= 0) return false
        const randRaw = random.random(seed)
        return randRaw < percentValue / 100
    },

    /**
     * Choose an item from an array with weights
     * @template T
     * @param {{ item: T, weight: number }[]} items 
     * @param {number} [seed]
     * @returns {T}
     */
    weights(items, seed = undefined) {
        if (!items || !items.length) return undefined

        let totalWeight = 0
        for (let i = 0; i < items.length; i++) {
            if (items[i].weight > 0) totalWeight += items[i].weight
        }
        if (totalWeight <= 0) return undefined

        let threshold = this.random(seed) * totalWeight

        let lastValidItem = undefined
        for (let i = 0; i < items.length; i++) {
            const weight = items[i].weight
            if (weight <= 0) continue

            lastValidItem = items[i].item

            if (threshold < weight) {
                return items[i].item
            }
            threshold -= weight
        }

        return lastValidItem

    }
}