import { CustomForm } from "@minecraft/server-ui"
import { gDP } from "../arxLib/dp"
import { fl } from "../lang/fetchLocalization"
import { RELEASE } from "../_main"
import { infoScreen } from "./_infoScreen"

/**
 * Display the player's permanent statistics in a CustomForm.
 * Statistics are stored in Dynamic Properties and survive RP death (DPManager.strongDPs)
 * @param {import("@minecraft/server").Player} player - The player to display statistics for
 */
export function infoAboutStatistics(player) {
    const form = new CustomForm(player, fl(player, 'info.statistics.title'))

    // Play time
    form.label(fl(player, 'info.statistics.play_time', [
        gDP(player, 'statistics:play_time_h', 0),
        gDP(player, 'statistics:play_time_min', 0)
    ]))
    form.divider()

    // Activity
    form.label(fl(player, 'info.statistics.mobs_killed', [gDP(player, 'statistics:mobs_killed', 0)]))
    form.spacer()
    form.label(fl(player, 'info.statistics.knockouts', [gDP(player, 'statistics:knockouts', 0)]))
    form.spacer()
    form.label(fl(player, 'info.statistics.distance', [Math.round(gDP(player, 'statistics:distance', 0))]))
    form.divider()

    // World interaction
    form.label(fl(player, 'info.statistics.blocks_broken', [gDP(player, 'statistics:blocks_broken', 0)]))
    form.spacer()
    form.label(fl(player, 'info.statistics.blocks_placed', [gDP(player, 'statistics:blocks_placed', 0)]))
    form.divider()

    // Magic
    form.label(fl(player, 'info.statistics.spells_cast', [gDP(player, 'statistics:spells_cast', 0)]))
    form.spacer()
    form.label(fl(player, 'info.statistics.mana_spent', [gDP(player, 'statistics:mana_spent', 0)]))

    // Back to menu
    form.spacer()
    form.button(fl(player, 'info.character.back'), () => {
        form.close()
        infoScreen(player)
    }, { imageDetails: { imagePackId: RELEASE.uuid, imageSrc: 'textures/ui/customUI/back.png?' } })

    form.show()
}