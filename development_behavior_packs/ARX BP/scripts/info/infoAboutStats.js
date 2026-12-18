import { CustomForm } from "@minecraft/server-ui"
import { fl } from "../lang/fetchLocalization"
import { Player } from "@minecraft/server"
import { EffectStacker } from "../effectStacker"
import { RELEASE } from "../_main"

/**
 * Info about player's stats
 * @param {Player} p 
 */
export function infoAboutStats(p) {
    // Recalculate stats

    // Show
    const form = new CustomForm(p, fl(p, 'info.stats.title'))
    form.label(fl(p, 'info.stats.click_to_see_details'))
    form.divider()

    for (const stackerName in EffectStacker.all) {
        const stacker = EffectStacker.get(stackerName)
        const func = () => {
            form.close()
            stacker.showStats(p)
        }
        const label = fl(p, 'effectStacker.' + stackerName)

        /** @type {import("@minecraft/server-ui").ButtonOptions} */
        const options = {}
        if (stacker.options?.iconPath) {
            options.imageDetails = {
                imagePackId: RELEASE.uuid,
                imageSrc: stacker.options.iconPath + '?'
            }
            options.tooltip = fl(p, `effectStacker.${stacker.name}.result`, [Number(stacker.count(p).toFixed(2))])
        }

        form.button(label, func, options)
    }

    form.show()
}