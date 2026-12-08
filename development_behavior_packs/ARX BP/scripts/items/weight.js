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
    'arx:delimiter': 10,
    'arx:dorionite_dismantler': 7,
    'arx:steel_heavy_crusher': 7,
    'arx:blood_waiting': 3,
    'arx:tearing_flesh': 2,
    'arx:fish_knife': 1,
    'arx:podlik': 1,
    'arx:vicious_dagger': 1,
    'arx:vicious_dagger_refined': 1,
    'arx:even': 3,
    'arx:cast_iron_hammer_crusher': 5,
    'arx:heavy_axe_with_chloronite_inlays': 7,
    'arx:petrified_sword': 5,
    'arx:dorionite_battleaxe': 7,
    'arx:dorionite_powered_battleaxe': 8,
    'arx:red_crystal_crusher': 7,
    'arx:steel_chorper': 6,
    'arx:durasteel_sword_with_bronze_inlays': 2,
    'arx:wooden_heavy_sword': 2,
    'arx:leave_axe': 5,
    'arx:cast_iron_board': 4,
    'arx:duraluminium_crusher': 5,
    'arx:bronze_crusher': 6,
    'arx:wooden_very_heavy_crusher': 3,
    'arx:elder_crusher': 3,
    'arx:caryite_and_toliriite_sword': 6,
    'arx:netherite_bonecrusher': 9,
    'arx:cast_netherite_crusher': 7,
    'arx:steel_heavy_sword': 5,
    'arx:dorionite_ripper': 7,
    'arx:toliriite_ripper': 6,
    'arx:red_crystal_heavy_sword': 8,
    'arx:toliriite_cutter': 5,
    'arx:bronze_crusher_with_cornelian': 7,
    'arx:lamenite_megahammer': 5,
    'arx:netherite_blade': 6,
    'arx:bronze_and_caryite_axe': 7,
    'arx:clear_dorionite_sword': 8,
    'arx:duraluminium_sword_with_draphorite_inlays': 6,
    'arx:dorionite_megahammer': 10,
    'arx:caryite_and_toliriite_wide_sword': 5,
    'arx:durasteel_extreme_long_sword': 13,
    'arx:bronze_hammer': 9,
    'arx:draphorite_sword': 7,
    'arx:duraluminium_dismantler_with_draphorite_inlays': 7,
    'arx:cast_iron_heavy_crusher': 9,
    'arx:cast_iron_battleaxe_with_chloronite_inlays': 7,
    'arx:durasteel_wide_greatsword': 15,
    'arx:wide_cross_sword': 7,
    'arx:harbinger_of_dawn': 8,
    'arx:caryite_delimiter': 7,
    'arx:caryite_sword_with_sapphire': 5,
    'arx:bronze_and_gold_alloy_battleaxe': 7,
    'arx:ravensword': 8,
    'arx:steel_longsword_with_altaite_inlays': 7,
    'arx:clear_caryite_crusher': 8,
    'arx:flesh_hell_sword': 5,
    'arx:cast_iron_greatsword': 13,
    'arx:elder_battleboard': 5,
    'arx:elder_white_crusher': 7,
    'arx:chloronite_big_sword': 6,
    'arx:duraluminium_delimiter': 5,
    'arx:scythe_naginitis': 3,
    'arx:vicious_lance': 3,
    'arx:vicious_lance_refined': 4,
    'arx:durasteel_sword_with_dorionite': 3,
    'arx:plumbum_dark_sword': 3,
    'arx:plumbum_simple_sword': 3,
    'arx:powered_steel_shortsword': 3,
    'arx:steel_shortsword': 2,
    'arx:chloronite_shortsword': 2,
    'arx:cast_iron_tooth': 3,
    'arx:steel_sword_with_gold_inlay': 3,
    'arx:holy_sword': 1,
    'arx:aluminium_simple_sword': 2,
    'arx:steel_simple_blade': 2,
    'arx:plumbum_saber': 3,

    'arx:staff_san': 1,
    'arx:staff_wooden': 1,
    'arx:staff_dragon': 1,
    'arx:staff_gold': 1,
    'arx:staff_of_phoenix': 1,
    'arx:staff_with_ruby': 1,
    'arx:staff_with_skull': 1,
    'arx:staff_of_forest': 1,
    'arx:staff_of_twilight': 1,
    'arx:staff_golden_with_chrysolite': 1,
    'arx:staff_simple_with_ruby': 1,
    'arx:staff_wooden_with_chrysolite': 1,
    'arx:staff_with_beryl': 1,
    'arx:staff_wooden_with_olivine': 1,
    'arx:staff_tin_with_gold': 1,
    'arx:staff_dorionite': 1,
    'arx:staff_steel_with_topaz': 1,
    'arx:staff_of_scarlet_moon': 1,
    'arx:staff_of_hell': 1,
    'arx:staff_of_snowlands': 1,
    'arx:staff_sin': 1,
    'arx:staff_of_shaman': 1,
    'arx:staff_precious': 1,
    'arx:staff_of_heaven': 1,
    'arx:vicious_staff': 1,
    'arx:vicious_staff_refined': 1,
    'arx:sturdy_staff': 3,
    'arx:golden_moon_radiance': 1,
    'arx:master_of_fates': 2,
    'arx:composite_toothed_sawsword': 5,

    // Особые предметы
    'arx:shackles': 3,
    'arx:heater': 3,

    // Одежда
    'arx:apprentice_robe': 2,
    'arx:archmage_robe': 2,
    'arx:big_hat': 1,
    'arx:big_hat_dyed_blue': 1,
    'arx:big_hat_dyed_red': 1,
    'arx:big_hat_dyed_white': 1,
    'arx:big_hat_dyed_black': 1,
    'arx:black_jacket': 2,
    'arx:bloody_robe': 2,
    'arx:blue_pirate_hat': 1,
    'arx:bone_mask': 1,
    'arx:cape_of_purple_dust': 1,
    'arx:cheap_cape': 1,
    'arx:citizen_clothes': 1,
    'arx:clothes_of_roaring_winds': 1,
    'arx:dealer_clothes': 2,
    'arx:demon_mask': 1,
    'arx:derek_hat': 1,
    'arx:diadem_of_desert_wanderer': 1,
    'arx:dress_of_green_rose': 1,
    'arx:elven_tunic': 1,
    'arx:exquisite_town_clothes': 2,
    'arx:farmers_clothes': 1,
    'arx:fox_mask': 1,
    'arx:fox_sakura_mask': 1,
    'arx:gown_of_desert_wanderer': 1,
    'arx:gray_dress': 1,
    'arx:night_hunter_dress': 1,
    'arx:horn_mask': 1,
    'arx:hu_tao_hat': 1,
    'arx:morning_forest_clothes': 1,
    'arx:night_vision_device': 1,
    'arx:pirate_clothes': 2,
    'arx:pirate_hat': 1,
    'arx:plague_doctor_mask': 1,
    'arx:purple_cape': 1,
    'arx:ranger_clothes': 2,
    'arx:red_cape': 1,
    'arx:red_hat': 1,
    'arx:rich_jacket': 2,
    'arx:robe_of_clouds': 2,
    'arx:robe_of_desert': 1,
    'arx:sailors_clothing': 1,
    'arx:scarlet_dress': 1,
    'arx:scientists_clothes': 1,
    'arx:shepherd_clothes': 1,
    'arx:simple_open_clothing': 1,
    'arx:simple_skin_clothes': 2,
    'arx:simple_worker_clothes': 1,
    'arx:slave_clothes': 1,
    'arx:steampunk_pants': 2,
    'arx:stroller_clothes': 3,
    'arx:traveler_cape': 2,
    'arx:wanderer_jacket': 3,
    'arx:watermelon_hat': 2,
    'arx:white_hat': 1,
    'arx:wide_hat': 1,
    'arx:women_face': 1,
    'arx:youkai_mask': 1,
    'arx:descriptor': 1,
    'arx:pink_dress': 1,
    'arx:home_gown': 1,
    'arx:blue_dawn_dress': 1,
    'arx:archer_coat': 2,
    'arx:astronomer_cape': 1,
    'arx:dark_captain_jacket': 2,
    'arx:dark_shepherd_clothes': 1,
    'arx:desert_traders_hood': 1,
    'arx:desert_traders_clothes': 2,
    'arx:eclipse_tunic': 1,
    'arx:elite_gown': 1,
    'arx:forest_fairy_bandages': 1,
    'arx:mantle_of_swamp_alchemist': 1,
    'arx:mayor_coat': 1,
    'arx:moon_fierce': 1,
    'arx:red_dress': 1,
    'arx:red_sunset_dress': 1,
    'arx:robe_of_dark_priest': 2,
    'arx:royal_gown': 1,
    'arx:scarlet_cape': 1,
    'arx:swordsman_clothes': 2,
    'arx:twilight_cape': 1,
    'arx:twilight_dress': 1,

    // Религиозная одежда
    'arx:pallas_apprentice_robe': 1,
    'arx:pires_apprentice_robe': 1,
    'arx:necro_mantle': 2,
    'arx:pallas_mage_mantle': 2,
    'arx:pires_mage_mantle': 2,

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
    'arx:crimson_armor': 7,
    'arx:dark_knight_armor': 5,
    'arx:dark_knight_helmet': 4,
    'arx:dragon_slayer_armor': 5,
    'arx:dragon_slayer_helmet': 4,
    'arx:duke_armor': 4,
    'arx:duke_helmet': 3,
    'arx:durasteel_armor': 6,
    'arx:durasteel_helmet': 5,
    'arx:heavy_plate_armor': 5,
    'arx:heavy_plate_helmet': 5,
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