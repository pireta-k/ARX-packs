import { ModalFormData, ActionFormData, FormCancelationReason, CustomForm, ObservableString, ObservableNumber, ObservableBoolean } from "@minecraft/server-ui"
import { gDP, sDP } from "../arxLib/dp"
import { fl, getPlayerLanguage, langMap } from "../lang/fetchLocalization"
import { isAdmin } from "../arxLib/admin"
import { Player, world } from "@minecraft/server"
import { infoScreen } from "./_infoScreen"
import { RELEASE } from "../_main"
import { Chat } from "../chat"

/**
 * User's options
 * @param {Player} p 
 */
export function arxSettings(p) {
    const newForm = new CustomForm(p, fl(p, 'info.settings.title'))

    // Mana display mode
    let manaDisplayModeDefaultDropdownPos = 0
    const manaDisplayMode = gDP(p, 'myRule:manaDisplayMode')
    if (manaDisplayMode === 'integers') manaDisplayModeDefaultDropdownPos = 0
    else if (manaDisplayMode === 'decimals') manaDisplayModeDefaultDropdownPos = 1
    else if (manaDisplayMode === 'none') manaDisplayModeDefaultDropdownPos = 2

    const manaDisplayModeIndex = new ObservableNumber(manaDisplayModeDefaultDropdownPos, { clientWritable: true })
    manaDisplayModeIndex.subscribe(arg => {
        if (arg === 0) sDP(p, 'myRule:manaDisplayMode', 'integers')
        else if (arg === 1) sDP(p, 'myRule:manaDisplayMode', 'decimals')
        else if (arg === 2) sDP(p, 'myRule:manaDisplayMode', 'none')
    })

    newForm.dropdown(fl(p, 'info.settings.mana_display'), manaDisplayModeIndex,
        [
            { label: fl(p, 'info.settings.mana_display.natural_numbers'), value: 0 },
            { label: fl(p, 'info.settings.mana_display.decimal'), value: 1 },
            { label: fl(p, 'info.settings.mana_display.not'), value: 2 },
        ])

    // Attack cd mode
    let showAttackCDModeDefaultDropdownPos = 0
    const showAttackCDMode = gDP(p, 'myRule:showAttackCDMode')
    if (showAttackCDMode === 'seconds') showAttackCDModeDefaultDropdownPos = 0
    else if (showAttackCDMode === 'secondsFloat') showAttackCDModeDefaultDropdownPos = 1
    else if (showAttackCDMode === 'ticks') showAttackCDModeDefaultDropdownPos = 2
    else if (showAttackCDMode === 'line') showAttackCDModeDefaultDropdownPos = 3
    else if (showAttackCDMode === 'none') showAttackCDModeDefaultDropdownPos = 4

    const showAttackCDModeIndex = new ObservableNumber(showAttackCDModeDefaultDropdownPos, { clientWritable: true })
    showAttackCDModeIndex.subscribe(arg => {
        if (arg === 0) sDP(p, 'myRule:showAttackCDMode', 'seconds')
        else if (arg === 1) sDP(p, 'myRule:showAttackCDMode', 'secondsFloat')
        else if (arg === 2) sDP(p, 'myRule:showAttackCDMode', 'ticks')
        else if (arg === 3) sDP(p, 'myRule:showAttackCDMode', 'line')
        else if (arg === 4) sDP(p, 'myRule:showAttackCDMode', 'none')
    })

    newForm.dropdown(fl(p, 'info.settings.attack_cd_display'), showAttackCDModeIndex,
        [
            { label: fl(p, 'info.settings.attack_cd_display.seconds_integers'), value: 0 },
            { label: fl(p, 'info.settings.attack_cd_display.seconds_fractional'), value: 1 },
            { label: fl(p, 'info.settings.attack_cd_display.ticks'), value: 2 },
            { label: fl(p, 'info.settings.attack_cd_display.line'), value: 3 },
            { label: fl(p, 'info.settings.attack_cd_display.not'), value: 4 },
        ])

    // Chat prefixes
    let chatPrefixesDefaultDropdownPos = 0
    const chatPrefixes = gDP(p, 'myRule:chatPrefixes')
    if (chatPrefixes === 'full') chatPrefixesDefaultDropdownPos = 0
    if (chatPrefixes === 'short') chatPrefixesDefaultDropdownPos = 1

    const chatPrefixesIndex = new ObservableNumber(chatPrefixesDefaultDropdownPos, { clientWritable: true })
    chatPrefixesIndex.subscribe(arg => {
        if (arg === 0) sDP(p, 'myRule:chatPrefixes', 'full')
        else if (arg === 1) sDP(p, 'myRule:chatPrefixes', 'short')
    })

    newForm.dropdown(fl(p, 'info.settings.chat_prefixes'), chatPrefixesIndex,
        [
            { label: fl(p, 'info.settings.chat_prefixes.full'), value: 0 },
            { label: fl(p, 'info.settings.chat_prefixes.short'), value: 1 },
        ])

    // Server performance
    const canSeeServerSpeedInInfoBookDefaultTogglePos = gDP(p, 'myRule:canSeeServerSpeedInInfoBook', false)

    const showServSpeedO = new ObservableBoolean(canSeeServerSpeedInInfoBookDefaultTogglePos, { clientWritable: true })
    showServSpeedO.subscribe(arg => {
        sDP(p, 'myRule:canSeeServerSpeedInInfoBook', arg)
    })

    newForm.toggle(fl(p, 'info.settings.performance'), showServSpeedO)

    // Dev mode
    const devModeDefaultTogglePos = gDP(p, 'myRule:devMode', false)

    const devModeO = new ObservableBoolean(devModeDefaultTogglePos, { clientWritable: true })
    devModeO.subscribe(arg => {
        sDP(p, 'myRule:devMode', arg)
    })

    newForm.toggle(fl(p, 'info.settings.dev_mode'), devModeO, { description: fl(p, 'info.settings.dev_mode.tooltip') })

    newForm.spacer()
    newForm.button(
        fl(p, 'info.settings.back'),
        () => {
            newForm.close()
            infoScreen(p)
        }, {
        imageDetails: {
            imagePackId: RELEASE.uuid,
            imageSrc: 'textures/ui/customUI/back.png?'
        }
    })

    // Show
    newForm.show()
}

/**
 * Show global setting
 * @param {Player} p 
 */
export function arxGlobalSettings(p) {

    const form = new CustomForm(p, fl(p, 'info.global_settings.title'))

    const generateGrassO = new ObservableBoolean(gDP(world, 'generateGrass') ?? false, { clientWritable: true })
    generateGrassO.subscribe(value => sDP(world, 'generateGrass', value))
    form.toggle(fl(p, 'info.global_settings.generate_grass'), generateGrassO, { description: fl(p, 'info.global_settings.generate_grass.tooltip') })

    const anticheatO = new ObservableBoolean(gDP(world, 'anticheat') ?? false, { clientWritable: true })
    anticheatO.subscribe(value => sDP(world, 'anticheat', value))
    form.toggle(fl(p, 'info.global_settings.anticheat'), anticheatO, { description: fl(p, 'info.global_settings.anticheat.tooltip') })

    const camerasO = new ObservableBoolean(gDP(world, 'allowArxCameras') ?? false, { clientWritable: true })
    camerasO.subscribe(value => sDP(world, 'allowArxCameras', value))
    form.toggle(fl(p, 'info.global_settings.allow_arx_cameras'), camerasO)

    const speechPathingMethodIndex = Chat.speechPathingMethodTypes.indexOf(gDP(world, 'speechPathingMethod') ?? 'simple3D')
    const speechPathingMethodO = new ObservableNumber(speechPathingMethodIndex === -1 ? 0 : speechPathingMethodIndex, { clientWritable: true })
    speechPathingMethodO.subscribe(num => sDP(world, 'speechPathingMethod', Chat.speechPathingMethodTypes[num]))
    form.dropdown(fl(p, 'info.global_settings.speech_pathing_method'), speechPathingMethodO, Chat.speechPathingMethodTypes.map(type => {
        return {
            label: fl(p, `info.global_settings.speech_pathing_method.${type}.label`),
            value: Chat.speechPathingMethodTypes.indexOf(type),
            description: fl(p, `info.global_settings.speech_pathing_method.${type}.description`),
        }
    }))

    form.show()
}