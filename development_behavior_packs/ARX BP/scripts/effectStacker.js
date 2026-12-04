import { ItemStack, Player, world } from "@minecraft/server";
import { getItem } from "./items/getItem";
import { CustomForm } from "@minecraft/server-ui";
import { fl } from "./lang/fetchLocalization";
import { checkForTrait } from "./traits/traitsOperations";
import { gDP } from "./arxLib/dp";
import { XP } from "./skills";
import { checkForItem } from "./items/checkForItem";
import { infoAboutStats } from "./info/infoAboutStats";
import { RELEASE } from "./_main";
import { WeaponSkillsSystem } from "./items/weaponSkills";
import { Weight } from "./items/weight";

/**
 * @typedef {object} EffectsStackerItem
 * @prop {(data: EffectsStackerData) => number | undefined} count - count effect. If () => 0 then system considers this item as inactive
 * @prop {string} localizationKey - effectStacker.effectStackerName. + this string
 * 
 * @typedef {object} EffectsStackerOptions
 * @prop {boolean} [includeRingsInData]
 * @prop {boolean} [includeMainhandItemInData]
 * @prop {number} [initialValue]
 * @prop {import("./arxLib/jsDocInterfaces").MinMaxOptionalInterface<number>} [bounds]
 * @prop {string} [iconPath]
 * 
 * @typedef {object} EffectsStackerData
 * @prop {Player} p
 * @prop {ItemStack} [ringL]
 * @prop {ItemStack} [ringR]
 * @prop {ItemStack} [mainhandItem]
 * @prop {number} [value] - current value
 */

/** A class to stack buffs and debuffs */
export class EffectsStacker {
    static all = {}
    /**
     * Get a stacker with desired name
     * @param {string} name 
     * @returns {EffectsStacker}
     */
    static get(name) {
        return this.all[name]
    }

    /** 
     * @param {string} name - Stacker's name. It localization is effectStacker. + this name
     * @param {EffectsStackerItem[]} items 
     * @param {EffectsStackerOptions} [options={}]  
     */
    constructor(name, items, options = {}) {
        this.name = name
        this.items = items
        this.options = options

        EffectsStacker.all[name] = this
    }

    /**
     * Count item
     * @param {EffectsStackerItem} item 
     * @param {EffectsStackerData} data 
     * @returns {number | null} - returns number if the block is active. Else returns null
     */
    #countItem(item, data) {
        const result = item.count(data)
        if (result === undefined || result === 0 || isNaN(result)) return null
        return result
    }

    /**
     * Create data
     * @param {Player} p 
     * @returns {EffectsStackerData}
     */
    #createData(p) {
        const data = {
            p: p
        }

        if (this.options?.includeRingsInData) {
            data.ringL = getItem(p, 'offhand')
            data.ringR = getItem(p, 'feet')
        }

        if (this.options?.includeMainhandItemInData) {
            data.mainhandItem = getItem(p, 'mainhand')
        }

        return data
    }

    /**
     * Apply min-max bounds to value
     * @param {number} value 
     * @returns {number}
     */
    #applybounds(value) {
        if (!this.options?.bounds) return value
        if (value < this.options.bounds.min) return this.options.bounds.min
        if (value > this.options.bounds.max) return this.options.bounds.max
        return value
    }

    /** 
     * Recount effect 
     * @param {Player} p 
     * @returns {number}
     */
    count(p) {
        if (!p?.isValid || !p instanceof Player) {
            console.error('Trying to recount effects for an invalid player')
            return undefined
        }

        const data = this.#createData(p)
        data.value = this.options.initialValue ?? 0

        for (const item of this.items) {
            const result = this.#countItem(item, data)
            if (result) data.value += result
        }

        // Check bounds
        data.value = this.#applybounds(data.value)

        return data.value
    }

    /**
     * Recount effects and get text
     * @param {Player} p 
     */
    showStats(p) {
        const form = new CustomForm(p, fl(p, `effectsStacker.${this.name}`))

        const data = this.#createData(p)
        const statResult = this.count(p)

        form.label(fl(p, `effectsStacker.${this.name}.result`, [Number(statResult.toFixed(2))]))
        form.divider()
        form.header(fl(p, 'effectsStacker.detailsTitle'))
        form.spacer()

        let somethingWorks = false

        if (this.options?.initialValue && this.options?.initialValue !== 0) {
            form.label(fl(p, 'effectsStacker.defaultValue', [this.options.initialValue]))
            somethingWorks = true
        }

        for (const item of this.items) {
            const result = this.#countItem(item, data)
            if (result) {
                somethingWorks = true
                const num = Number(result.toFixed(2))
                const prefix = num >= 0 ? '+' : ''
                form.label(
                    fl(p,
                        `effectsStacker.detailsWrapper`,
                        [prefix, num, fl(p, `effectsStacker.${this.name}.${item.localizationKey}`)]
                    )
                )
            }
        }
        if (!somethingWorks) form.label(fl(p, 'effectsStacker.noEffects'))

        form.divider()

        if (this.options?.bounds) {
            form.header(fl(p, 'effectsStacker.bounds'))
            form.spacer()
            if (this.options.bounds.min !== undefined) form.label(fl(p, 'effectsStacker.cant_be_less', [this.options.bounds.min]))
            if (this.options.bounds.max !== undefined) form.label(fl(p, 'effectsStacker.cant_be_more', [this.options.bounds.max]))
            form.divider()
        }

        form.button(fl(p, 'effectsStacker.seeOtherStats'),
            () => {
                form.close()
                infoAboutStats(p)
            },
            {
                imageDetails: {
                    imagePackId: RELEASE.uuid,
                    imageSrc: 'textures/ui/customUI/back.png?'
                }
            }
        )

        form.show()
    }
}

// ===========================================================================================================================================

new EffectsStacker(
    'basicStrength',
    [
        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_gold_ruby') return 1 }, localizationKey: 'ring_gold' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_gold_ruby') return 1 }, localizationKey: 'ring_gold' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_naginitis_ruby') return 2 }, localizationKey: 'ring_naginitis' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_naginitis_ruby') return 2 }, localizationKey: 'ring_naginitis' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_caryite_ruby') return 3 }, localizationKey: 'ring_caryite' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_caryite_ruby') return 3 }, localizationKey: 'ring_caryite' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_toliriite_ruby') return 4 }, localizationKey: 'ring_toliriite' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_toliriite_ruby') return 4 }, localizationKey: 'ring_toliriite' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_lamenite_ruby') return 5 }, localizationKey: 'ring_lamenite' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_lamenite_ruby') return 5 }, localizationKey: 'ring_lamenite' },

        { count: (data) => { if (data.p.getProperty('arx:is_knocked')) return -9999 }, localizationKey: 'knocked' },
        { count: (data) => { if (!gDP(data.p, 'hasRegisteredCharacter')) return -9999 }, localizationKey: 'no_character' },

        { count: (data) => { if (checkForItem(data.p, 'legs', 'arx:durasteel_bracers')) return 1 }, localizationKey: 'durasteel_bracers' },
        { count: (data) => { if (checkForItem(data.p, 'legs', 'arx:amul_bloody_circle')) return 0.5 }, localizationKey: 'amul_bloody_circle' },
        { count: (data) => { if (checkForItem(data.p, 'legs', 'arx:amul_essence_of_vicious_demon')) return 3 }, localizationKey: 'amul_essence_of_vicious_demon' },

        { count: (data) => { if (checkForItem(data.p, 'legs', 'arx:big_bag')) return -8 }, localizationKey: 'bag' },
        { count: (data) => { if (checkForItem(data.p, 'legs', 'arx:default_bag')) return -4 }, localizationKey: 'bag' },
        { count: (data) => { if (checkForItem(data.p, 'legs', 'arx:mini_bag')) return -1 }, localizationKey: 'bag' },

        { count: (data) => XP.getLevel(data.p, 'strength') / 2, localizationKey: 'skill' },

        {
            count: (data) => {
                if (checkForTrait(data.p, 'loner')) {
                    if (data.p.dimension.getEntities({ type: 'minecraft:player', maxDistance: 8, location: data.p.location }).length === 1) return -0.5
                    return 0.5
                }
            }, localizationKey: 'loner_trait'
        },

        { count: (data) => { if (gDP(data.p, 'statsBonusByFiolix') > 0) return 2 }, localizationKey: 'fiolix' },

        {
            count: (data) => {
                let result = 0
                switch (gDP(data.p, 'stressLevel')) {
                    case 4: result = checkForTrait(data.p, 'conscious') ? -3 : -4; break
                    case 3: result = -2; break
                    case 2: result = -1; break
                    case -2: result = 1; break
                    case -3: result = 2; break
                    case -4: result = 3; break
                }
                return result
            }, localizationKey: 'stress'
        },
        { count: (data) => gDP(data.p, 'overLoading') * -3, localizationKey: 'overLoading' },
        { count: (data) => { if (gDP(data.p, 'prohibit_damage') > 0) return -99999 }, localizationKey: 'prohibit_damage' },
        { count: (data) => Math.ceil(gDP(data.p, 'attackCD') / 20) * -4, localizationKey: 'cd' },

        { count: (data) => WeaponSkillsSystem.api.getArgValues(data.mainhandItem, 'sharp').attackBuff, localizationKey: 'sharp_wskill_buff' },
        { count: (data) => WeaponSkillsSystem.api.getArgValues(data.mainhandItem, 'heavy').damageBonus, localizationKey: 'heavy_wskill_buff' },

    ],
    { includeRingsInData: true, includeMainhandItemInData: true, initialValue: 0.5, iconPath: 'textures/ui/effects_stacker/basicStrength.png' }
)

new EffectsStacker(
    'manaRegeneration',
    [
        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_aluminum_beryl') return 0.3 }, localizationKey: 'ring_aluminum' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_aluminum_beryl') return 0.3 }, localizationKey: 'ring_aluminum' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_gold_beryl') return 0.8 }, localizationKey: 'ring_gold' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_gold_beryl') return 0.8 }, localizationKey: 'ring_gold' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_naginitis_beryl') return 1.5 }, localizationKey: 'ring_naginitis' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_naginitis_beryl') return 1.5 }, localizationKey: 'ring_naginitis' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_caryite_beryl') return 2.5 }, localizationKey: 'ring_caryite' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_caryite_beryl') return 2.5 }, localizationKey: 'ring_caryite' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_malafiotironite_beryl') return 3.8 }, localizationKey: 'ring_malafiotironite' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_malafiotironite_beryl') return 3.8 }, localizationKey: 'ring_malafiotironite' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_lamenite_beryl') return 5 }, localizationKey: 'ring_lamenite' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_lamenite_beryl') return 5 }, localizationKey: 'ring_lamenite' },


        { count: (data) => { if (gDP(data.p, 'MPRegenBonusFromPotion') > 0) return 0.3 }, localizationKey: 'potion_bonus' },
        { count: (data) => { if (gDP(data.p, 'MPRegenBonusFromPotionImproved') > 0) return 1 }, localizationKey: 'potion_bonus_improved' },

        { count: (data) => (gDP(data.p, 'MPRegenPermanentBonus') ?? 0) / 10, localizationKey: 'perma_bonus' },

        { count: (data) => { if (checkForTrait(data.p, 'wise')) return 0.2 }, localizationKey: 'trait_wise' },
        { count: (data) => { if (checkForTrait(data.p, 'paranoid')) return -0.2 }, localizationKey: 'trait_paranoid' },

        {
            count: (data) => {
                let result = 0
                switch (gDP(data.p, 'stressLevel')) {
                    case 4: result = checkForTrait(data.p, 'conscious') ? -0.3 : -0.4; break
                    case 3: result = -0.2; break
                    case 2: result = -0.1; break
                    case -2: result = 0.1; break
                    case -3: result = 0.2; break
                    case -4: result = 0.4; break
                }
                return result
            }, localizationKey: 'stress'
        },

        { count: (data) => XP.getLevel(data.p, 'mp_regen') / 3, localizationKey: 'skill' },
        { count: (data) => WeaponSkillsSystem.api.getArgValues(data.mainhandItem, 'manaRegen').mpRegenBonus, localizationKey: 'manaRegen_wskill_buff' },
    ],
    { includeRingsInData: true, includeMainhandItemInData: true, initialValue: 0.1, bounds: { min: 0 }, iconPath: 'textures/ui/effects_stacker/manaRegeneration.png' }
)

new EffectsStacker(
    'maxMana',
    [
        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_aluminum_sapphire') return 5 }, localizationKey: 'ring_aluminum' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_aluminum_sapphire') return 5 }, localizationKey: 'ring_aluminum' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_gold_sapphire') return 10 }, localizationKey: 'ring_gold' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_gold_sapphire') return 10 }, localizationKey: 'ring_gold' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_naginitis_sapphire') return 20 }, localizationKey: 'ring_naginitis' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_naginitis_sapphire') return 20 }, localizationKey: 'ring_naginitis' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_caryite_sapphire') return 30 }, localizationKey: 'ring_caryite' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_caryite_sapphire') return 30 }, localizationKey: 'ring_caryite' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_malafiotironite_sapphire') return 40 }, localizationKey: 'ring_malafiotironite' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_malafiotironite_sapphire') return 40 }, localizationKey: 'ring_malafiotironite' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_lamenite_sapphire') return 50 }, localizationKey: 'ring_lamenite' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_lamenite_sapphire') return 50 }, localizationKey: 'ring_lamenite' },


        { count: (data) => { if (checkForItem(data.p, "Head", "arx:royal_sorrel_flower")) return 5 }, localizationKey: 'royal_sorrel_flower' },

        { count: (data) => { if (gDP(data.p, 'maxMPBonusFromPotion') > 0) return 15 }, localizationKey: 'potion_bonus' },
        { count: (data) => { if (gDP(data.p, 'maxMPBonusFromPotionImproved') > 0) return 45 }, localizationKey: 'potion_bonus_improved' },

        { count: (data) => { if (gDP(data.p, 'statsBonusByFiolix') > 0) return 10 }, localizationKey: 'fiolix' },

        { count: (data) => { if (checkForTrait(data.p, 'enlightened')) return 5 }, localizationKey: 'trait_enlightened' },
        { count: (data) => { if (checkForTrait(data.p, 'stupid')) return -5 }, localizationKey: 'trait_stupid' },

        {
            count: (data) => {
                let result = 0
                switch (gDP(data.p, 'stressLevel')) {
                    case 4: result = checkForTrait(data.p, 'conscious') ? -15 : -20; break
                    case 3: result = -10; break
                    case 2: result = -5; break
                    case -2: result = 5; break
                    case -3: result = 10; break
                    case -4: result = 15; break
                }
                return result
            }, localizationKey: 'stress'
        },

        { count: (data) => XP.getLevel(data.p, 'mana') * 5, localizationKey: 'skill' },
        { count: (data) => gDP(data.p, 'MPPermanentBonus', 0), localizationKey: 'perma_bonus' },
        { count: (data) => WeaponSkillsSystem.api.getArgValues(data.mainhandItem, 'mana').manaBonus, localizationKey: 'mana_wskill_buff' },
    ],
    { includeRingsInData: true, includeMainhandItemInData: true, initialValue: 20, bounds: { min: 0 }, iconPath: 'textures/ui/effects_stacker/maxMana.png' }
)

new EffectsStacker(
    'spellDistance',
    [
        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_aluminum_aquamarine') return 1 }, localizationKey: 'ring_aluminum' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_aluminum_aquamarine') return 1 }, localizationKey: 'ring_aluminum' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_gold_aquamarine') return 2 }, localizationKey: 'ring_gold' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_gold_aquamarine') return 2 }, localizationKey: 'ring_gold' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_naginitis_aquamarine') return 3 }, localizationKey: 'ring_naginitis' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_naginitis_aquamarine') return 3 }, localizationKey: 'ring_naginitis' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_caryite_aquamarine') return 4 }, localizationKey: 'ring_caryite' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_caryite_aquamarine') return 4 }, localizationKey: 'ring_caryite' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_malafiotironite_aquamarine') return 5 }, localizationKey: 'ring_malafiotironite' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_malafiotironite_aquamarine') return 5 }, localizationKey: 'ring_malafiotironite' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_lamenite_aquamarine') return 6 }, localizationKey: 'ring_lamenite' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_lamenite_aquamarine') return 6 }, localizationKey: 'ring_lamenite' },

        { count: (data) => XP.getLevel(data.p, 'mp_range'), localizationKey: 'skill' },
    ],
    { includeRingsInData: true, initialValue: 12, bounds: { min: 1 }, iconPath: 'textures/ui/effects_stacker/spellDistance.png' }
)

new EffectsStacker(
    'speed',
    [
        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_aluminum_chrysolite') return 5 }, localizationKey: 'ring_aluminum' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_aluminum_chrysolite') return 5 }, localizationKey: 'ring_aluminum' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_gold_chrysolite') return 10 }, localizationKey: 'ring_gold' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_gold_chrysolite') return 10 }, localizationKey: 'ring_gold' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_naginitis_chrysolite') return 20 }, localizationKey: 'ring_naginitis' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_naginitis_chrysolite') return 20 }, localizationKey: 'ring_naginitis' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_caryite_chrysolite') return 30 }, localizationKey: 'ring_caryite' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_caryite_chrysolite') return 30 }, localizationKey: 'ring_caryite' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_toliriite_chrysolite') return 40 }, localizationKey: 'ring_toliriite' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_toliriite_chrysolite') return 40 }, localizationKey: 'ring_toliriite' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_lamenite_chrysolite') return 50 }, localizationKey: 'ring_lamenite' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_lamenite_chrysolite') return 50 }, localizationKey: 'ring_lamenite' },

        { count: (data) => { if (data.ringR?.typeId === 'arx:leg_bag_dual') return -8 }, localizationKey: 'leg_bag_dual' },

        { count: (data) => XP.getLevel(data.p, 'running') * 2, localizationKey: 'skill' },
        { count: (data) => gDP(data.p, 'blockingPlayerWasAttacked') * -1.2, localizationKey: 'hitted_when_blocking' },
        { count: (data) => Math.round((gDP(data.p, 'height') - 150) / 9), localizationKey: 'height' },
        { count: (data) => { if (data.p.isInWater) return XP.getLevel(data.p, 'swimming') * 5 }, localizationKey: 'swimming_buff_from_skill' },
        { count: (data) => { if (gDP(data.p, 'statsBonusByFiolix') > 0) return 25 }, localizationKey: 'fiolix' },

        { count: (data) => { if (gDP(data.p, 'speedBoost:level0') > 0) return 10 }, localizationKey: 'spell0' },
        { count: (data) => { if (gDP(data.p, 'speedBoost:level1') > 0) return 20 }, localizationKey: 'spell1' },
        { count: (data) => { if (gDP(data.p, 'speedBoost:level2') > 0) return 40 }, localizationKey: 'spell2' },
        { count: (data) => { if (gDP(data.p, 'speedBoost:level3') > 0) return 80 }, localizationKey: 'spell3' },

        { count: (data) => gDP(data.p, 'speedBoostAfterKnockout'), localizationKey: 'speed_boost_after_knockout' },
        { count: (data) => gDP(data.p, 'overLoading') * -12, localizationKey: 'overLoading' },
        { count: (data) => gDP(data.p, 'weightLoading') * -2, localizationKey: 'weightLoading' },
        { count: (data) => -(Math.abs(gDP(data.p, 'freezing')) / 2), localizationKey: 'temperature' },
        {
            count: (data) => {
                const lightLevel = data.p.lightLevel
                if (lightLevel < 6) return (6 - lightLevel) * 5
            }, localizationKey: 'darkness'
        },

        {
            count: (data) => {
                const wetness = gDP(data.p, 'wetness')
                if (wetness >= 200 && wetness < 400) return -10
            }, localizationKey: 'wet'
        },
        { count: (data) => { if (gDP(data.p, 'wetness') >= 400) return -20 }, localizationKey: 'very_wet' },
        { count: (data) => { if (data.p.isSprinting) return +25 }, localizationKey: 'sprinting' },

        {
            count: (data) => {
                let result = 0
                switch (gDP(data.p, 'stressLevel')) {
                    case 4: result = checkForTrait(data.p, 'conscious') ? -30 : -40; break
                    case 3: result = -20; break
                    case 2: result = -10; break
                    case -2: result = 10; break
                    case -3: result = 20; break
                    case -4: result = 30; break
                }
                return result
            }, localizationKey: 'stress'
        },
        { count: (data) => WeaponSkillsSystem.api.getArgValues(data.mainhandItem, 'balanced').speedBuffPercent, localizationKey: 'balanced_wskill_buff' },
        { count: (data) => -gDP(data.p, 'slowByCrippling', 0) * WeaponSkillsSystem.skills.crippling.args.slowPercent, localizationKey: 'slow_by_crippling' },
    ],
    { includeRingsInData: true, includeMainhandItemInData: true, initialValue: 100, bounds: { min: 5 }, iconPath: 'textures/ui/effects_stacker/speed.png' }
)

new EffectsStacker(
    'jumpBoost',
    [
        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_naginitis_olivine') return 1 }, localizationKey: 'ring_naginitis' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_naginitis_olivine') return 1 }, localizationKey: 'ring_naginitis' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_toliriite_olivine') return 2 }, localizationKey: 'ring_toliriite' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_toliriite_olivine') return 2 }, localizationKey: 'ring_toliriite' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_lamenite_olivine') return 3 }, localizationKey: 'ring_lamenite' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_lamenite_olivine') return 3 }, localizationKey: 'ring_lamenite' },

        { count: (data) => { if (gDP(data.p, 'statsBonusByFiolix') > 0) return 1 }, localizationKey: 'fiolix' },

        {
            count: (data) => {
                let result = 0
                switch (gDP(data.p, 'stressLevel')) {
                    case 4: result = checkForTrait(data.p, 'conscious') ? -2 : -3; break
                    case 3: result = -1; break
                    case -3: result = 1; break
                    case -4: result = 2; break
                }
                return result
            }, localizationKey: 'stress'
        },
        {
            count: (data) => {
                const wetness = gDP(data.p, 'wetness')
                if (wetness >= 200 && wetness < 400) return -1
            }, localizationKey: 'wet'
        },
        { count: (data) => { if (gDP(data.p, 'wetness') >= 400) return -2 }, localizationKey: 'very_wet' },
        { count: (data) => -gDP(data.p, 'overLoading'), localizationKey: 'overLoading' },
    ],
    { includeRingsInData: true, initialValue: 0, bounds: { min: 0 }, iconPath: 'textures/ui/effects_stacker/jumpBoost.png' }
)

new EffectsStacker(
    'maxHP',
    [
        { count: (data) => XP.getLevel(data.p, 'hp') * 2, localizationKey: 'skill' },
    ],
    { initialValue: 16, bounds: { min: 1 }, iconPath: 'textures/ui/effects_stacker/maxHP.png' }
)

new EffectsStacker(
    'xpBonus',
    [
        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_aluminum_zircon') return 0.05 }, localizationKey: 'ring_aluminum' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_aluminum_zircon') return 0.05 }, localizationKey: 'ring_aluminum' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_gold_zircon') return 0.1 }, localizationKey: 'ring_gold' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_gold_zircon') return 0.1 }, localizationKey: 'ring_gold' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_naginitis_zircon') return 0.2 }, localizationKey: 'ring_naginitis' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_naginitis_zircon') return 0.2 }, localizationKey: 'ring_naginitis' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_caryite_zircon') return 0.3 }, localizationKey: 'ring_caryite' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_caryite_zircon') return 0.3 }, localizationKey: 'ring_caryite' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_malafiotironite_zircon') return 0.4 }, localizationKey: 'ring_malafiotironite' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_malafiotironite_zircon') return 0.4 }, localizationKey: 'ring_malafiotironite' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_lamenite_zircon') return 0.5 }, localizationKey: 'ring_lamenite' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_lamenite_zircon') return 0.5 }, localizationKey: 'ring_lamenite' },


        { count: (data) => { if (checkForItem(data.p, 'legs') === 'arx:amul_higher_knowledge') return 0.5 }, localizationKey: 'amul_higher_knowledge' },

        { count: (data) => { if (checkForTrait(data.p, 'genius')) return 0.1 }, localizationKey: 'trait_genius' },
        { count: (data) => { if (checkForTrait(data.p, 'lazy')) return -0.1 }, localizationKey: 'trait_lazy' },

        { count: (data) => WeaponSkillsSystem.api.getArgValues(data.mainhandItem, 'training').xpBonusPercent / 100, localizationKey: 'training_wskill_buff' },

    ],
    { includeRingsInData: true, includeMainhandItemInData: true, initialValue: 1, bounds: { min: 0 }, iconPath: 'textures/ui/effects_stacker/xpBonus.png' }
)

new EffectsStacker(
    'weightLimit',
    [
        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_aluminum_cornelian') return 1 }, localizationKey: 'ring_aluminum' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_aluminum_cornelian') return 1 }, localizationKey: 'ring_aluminum' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_gold_cornelian') return 2 }, localizationKey: 'ring_gold' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_gold_cornelian') return 2 }, localizationKey: 'ring_gold' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_naginitis_cornelian') return 3 }, localizationKey: 'ring_naginitis' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_naginitis_cornelian') return 3 }, localizationKey: 'ring_naginitis' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_caryite_cornelian') return 4 }, localizationKey: 'ring_caryite' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_caryite_cornelian') return 4 }, localizationKey: 'ring_caryite' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_toliriite_cornelian') return 5 }, localizationKey: 'ring_toliriite' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_toliriite_cornelian') return 5 }, localizationKey: 'ring_toliriite' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_lamenite_cornelian') return 6 }, localizationKey: 'ring_lamenite' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_lamenite_cornelian') return 6 }, localizationKey: 'ring_lamenite' },

        // Bags for feet slot
        { count: (data) => { if (data.ringR?.typeId === 'arx:leg_bag') return 1 }, localizationKey: 'leg_bag' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:leg_bag_dual') return 2 }, localizationKey: 'leg_bag_dual' },

        // Default bags
        {
            count: (data) => {
                const item = getItem(data.p, 'legs')
                switch (item?.typeId) {
                    case 'arx:belt_bag': return 1
                    case 'arx:big_bag': return 8
                    case 'arx:default_bag': return 4
                    case 'arx:mini_bag': return 2
                }
            }, localizationKey: 'bag'
        },

        { count: (data) => { if (gDP(data.p, 'weighLimitBonusByPotion', 0) > 0) return 2 }, localizationKey: 'potion' },
        { count: (data) => { if (gDP(data.p, 'weighLimitBonusByPotionImproved', 0) > 0) return 6 }, localizationKey: 'potion_improved' },
        { count: (data) => gDP(data.p, 'weightLimitPermanentBonus', 0) / 2, localizationKey: 'perma_bonus' },

        { count: (data) => { if (checkForTrait(data.p, 'powerful')) return 1 }, localizationKey: 'trait_powerful' },
        { count: (data) => XP.getLevel(data.p, 'endurance'), localizationKey: 'skill' },
        { count: (data) => { if (gDP(data.p, 'statsBonusByFiolix', 0) > 0) return 2 }, localizationKey: 'fiolix' },
    ],
    { includeRingsInData: true, initialValue: 4, bounds: { min: 3 }, iconPath: 'textures/ui/effects_stacker/weightLimit.png' }
)

new EffectsStacker(
    'weightLoading',
    [
        { count: (data) => Weight.countInventoryLoading(data.p), localizationKey: 'from_inv' },
        {
            count: (data) => {
                if (data.p.hasRiders) {
                    return 3
                }
            },
            localizationKey: 'from_carried_player_base'
        },
        {
            count: (data) => {
                if (data.p.hasRiders) {
                    const carriedPlayer = data.p.riders[0]
                    return gDP(carriedPlayer, 'weightLoading', 0)
                }
            },
            localizationKey: 'from_carried_player_inv'
        },
    ], { bounds: { min: 0 } }
)

new EffectsStacker(
    'rangedAccuracy',
    [
        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_aluminum_topaz') return 1 }, localizationKey: 'ring_aluminum' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_aluminum_topaz') return 1 }, localizationKey: 'ring_aluminum' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_gold_topaz') return 2 }, localizationKey: 'ring_gold' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_gold_topaz') return 2 }, localizationKey: 'ring_gold' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_naginitis_topaz') return 3 }, localizationKey: 'ring_naginitis' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_naginitis_topaz') return 3 }, localizationKey: 'ring_naginitis' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_caryite_topaz') return 4 }, localizationKey: 'ring_caryite' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_caryite_topaz') return 4 }, localizationKey: 'ring_caryite' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_toliriite_topaz') return 5 }, localizationKey: 'ring_toliriite' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_toliriite_topaz') return 5 }, localizationKey: 'ring_toliriite' },

        { count: (data) => { if (data.ringL?.typeId === 'arx:ring_lamenite_topaz') return 6 }, localizationKey: 'ring_lamenite' },
        { count: (data) => { if (data.ringR?.typeId === 'arx:ring_lamenite_topaz') return 6 }, localizationKey: 'ring_lamenite' },

        { count: (data) => XP.getLevel(data.p, 'shooting'), localizationKey: 'skill' },

        { count: (data) => { if (gDP(data.p, 'shootingBoostBySpell_plus2') > 0) return 2 }, localizationKey: 'spell_bonus' },
        { count: (data) => { if (gDP(data.p, 'shootingBoostBySpell_plus4') > 0) return 4 }, localizationKey: 'spell_bonus_improved' },
        { count: (data) => { if (gDP(data.p, 'shootingBoostBySpell_minus2') > 0) return -2 }, localizationKey: 'spell_debuff' },
        { count: (data) => { if (gDP(data.p, 'shootingBoostBySpell_minus4') > 0) return -4 }, localizationKey: 'spell_debuff_improved' },
        {
            count: (data) => {
                const lightLevel = data.p.lightLevel
                if (lightLevel < 6) return (6 - lightLevel)
            }, localizationKey: 'darkness'
        },
        {
            count: (data) => {
                let result = 0
                switch (gDP(data.p, 'stressLevel')) {
                    case 4: result = checkForTrait(data.p, 'conscious') ? -3 : -4; break
                    case 3: result = -2; break
                    case 2: result = -1; break
                    case -2: result = 1; break
                    case -3: result = 2; break
                    case -4: result = 3; break
                }
                return result
            }, localizationKey: 'stress'
        },
    ],
    { includeRingsInData: true, initialValue: 0, bounds: { min: 0, max: 20 }, iconPath: 'textures/ui/effects_stacker/rangedAccuracy.png' }
)