import { ItemStack, Player } from "@minecraft/server";
import { getItem } from "./getItem";
import { gDP, sDP } from '../arxLib/dp'
import { EffectsStacker } from "../effectStacker";
import { WeaponSkillsSystem } from "./weaponSkills";

export class Weight {
    /**
     * Get player's inventory total weight
     * @param {Player} player 
     * @returns {number}
     */
    static countInventoryLoading(player) {
        /** @type {ItemStack[]} */
        const allItems = getItem(player, 'all')
        let invLoading = 0

        for (const item of allItems) {
            const typeId = item.typeId

            if (typeId in itemsWeight) {
                // Add weight
                let itemWeight = itemsWeight[typeId]

                // WSkills
                itemWeight -= WeaponSkillsSystem.api.getArgValues(item, 'handy').weightReduction ?? 0
                itemWeight += WeaponSkillsSystem.api.getArgValues(item, 'heavy').weightBonus ?? 0

                if (itemWeight < 0) itemWeight = 0

                invLoading += itemWeight
            }
        }

        return invLoading
    }

    /**
     * Recount player's weight
     * @param {Player} player 
     * @returns {undefined}
     */
    static recount(player) {
        const weighLimit = EffectsStacker.get('weightLimit').count(player)
        let weightLoading = this.countInventoryLoading(player)

        // От переносимого игрока
        if (player.hasRiders) {
            // Player's butt weight
            weightLoading += 3
            // Grant a weight from a carried player
            const carriedPlayer = player.riders[0]
            if (carriedPlayer) {
                weightLoading += gDP(carriedPlayer, "weightLoading")
            }
        }

        // Save
        sDP(player, 'weighLimit', weighLimit)
        sDP(player, 'weightLoading', weightLoading)

        const overLoadingSkew = weightLoading - weighLimit
        const overLoading = overLoadingSkew >= 0 ? overLoadingSkew : 0
        sDP(player, 'overLoading', overLoading)
    }
}

const itemsWeight = {
    'arx:costorub': 4,
    'arx:cult_warrior_sword': 2,
    'arx:blood_waiting': 3,
    'arx:tearing_flesh': 2,
    'arx:fish_knife': 1,
    'arx:podlik': 1,
    'arx:vicious_dagger': 1,
    'arx:vicious_dagger_refined': 1,
    'arx:scythe_naginitis': 3,
    'arx:vicious_lance': 3,
    'arx:vicious_lance_refined': 4,
    'arx:composite_toothed_sawsword': 5,

    'arx:staff_wooden': 1,
    'arx:staff_dragon': 1,
    'arx:staff_gold': 1,
    'arx:staff_with_skull': 1,
    'arx:staff_golden_with_chrysolite': 1,
    'arx:staff_simple_with_ruby': 1,
    'arx:staff_wooden_with_chrysolite': 1,
    'arx:staff_with_beryl': 1,
    'arx:staff_wooden_with_olivine': 1,
    'arx:staff_aluminum_with_gold': 1,
    'arx:staff_dorionite': 1,
    'arx:staff_steel_with_topaz': 1,
    'arx:staff_of_scarlet_moon': 1,
    'arx:vicious_staff': 1,
    'arx:vicious_staff_refined': 1,
    'arx:sturdy_staff': 3,
    'arx:golden_moon_radiance': 1,
    'arx:master_of_fates': 2,

    // Особые предметы
    'arx:shackles': 3,
    'arx:heater': 3,

    // Одежда
    'arx:big_hat': 1,
    'arx:big_hat_dyed_blue': 1,
    'arx:big_hat_dyed_red': 1,
    'arx:big_hat_dyed_white': 1,
    'arx:big_hat_dyed_black': 1,
    'arx:demon_mask': 1,
    'arx:derek_hat': 1,
    'arx:hu_tao_hat': 1,
    'arx:night_vision_device': 1,
    'arx:plague_doctor_mask': 1,
    'arx:wide_hat': 1,
    'arx:descriptor': 1,

    // Лёгкая броня
    'arx:armored_blue_clothes': 3,
    'arx:armored_chain_mail_armor': 4,
    'arx:armored_robe': 4,
    'arx:beryl_armor': 2,
    'arx:crown_with_ruby': 2,
    'arx:dwarf_armor': 4,
    'arx:dwarf_helmet': 3,
    'arx:golden_crown': 3,
    'arx:golden_silk_coat': 3,
    'arx:knight_chain_mail': 4,
    'arx:knight_chain_mail_helmet': 3,
    'arx:knight_light_armor': 4,
    'arx:knight_light_helmet': 3,
    'arx:light_chestplate': 2,
    'arx:lightweight_combat_armor': 3,
    'arx:militiaman_armor': 3,
    'arx:militiaman_helmet': 3,
    'arx:moon_mask': 2,
    'arx:night_knight': 3,
    'arx:night_knight_helmet': 3,
    'arx:precious_coat': 3,
    'arx:protector_armor': 4,
    'arx:raven_armor': 5,
    'arx:silk_reinforced_armor': 3,
    'arx:skull_mask': 2,
    'arx:warrior_chain_mail': 3,
    'arx:warrior_helmet': 3,

    'arx:pallas_assasin_clothing': 3,
    'arx:pires_ranger_coat': 3,

    'arx:baron_gambeson': 4,
    'arx:desert_protector_armor': 4,
    'arx:hell_fighter_armor': 3,
    'arx:swordsman_armor': 4,
    'arx:light_leather_armor': 3,
    'arx:snow_lord_armor': 5,

    // Тяжёлая броня
    'arx:knight_armor': 5,
    'arx:knight_helmet': 4,
    'arx:knight_steel_armor': 5,
    'arx:northerner_armor': 7,
    'arx:northerner_helmet': 6,
    'arx:old_camp_armor': 6,
    'arx:precursor_armor': 6,
    'arx:precursor_helmet': 6,
    'arx:purple_plate_helmet': 5,
    'arx:purple_plates': 6,
    'arx:steeletherite_armor': 8,
    'arx:lamenite_plate_armor': 8,

    'arx:silver_samurai_helmet': 6,
    'arx:silver_samurai_armor': 8,
    'arx:plate_chainmail_armor': 6,
    'arx:snow_warrior_armor': 7,

    'arx:pires_paladin_armor': 5,
    'arx:pallas_conqueror_armor': 7,
}