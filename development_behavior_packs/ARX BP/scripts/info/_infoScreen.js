import { Player, world } from "@minecraft/server"

import { infoAboutStats } from "./infoAboutStats"
import { infoAboutStatistics } from "./infoAboutStatistics"
import { knownSpellsBook } from "./knownSpellsBook"
import { infoAboutTraits } from "./infoAboutTraits"
import { arxSettings, arxGlobalSettings } from "./arxSettings"
import { simpleDevOptions } from "./devOptions"
import { infoAboutArxDevs } from "./devs"
import { questsInfo } from '../quests'
import { XP } from "../skills"

import { getStabilityTestResult } from '../stabilityTesting'
import { gDP, sDP } from "../arxLib/dp"
import { fl } from "../lang/fetchLocalization"
import { isAdmin } from "../arxLib/admin"
import { launchCameraUI } from "../camera/launchCameraUI"
import { UI } from "../arxLib/UI"
import { CustomForm, ObservableString } from "@minecraft/server-ui"
import { foodRegistry } from "../food/food"
import { RELEASE } from "../_main"

/**
 * Menu form
 * @param {Player} player 
 */
export function infoScreen(player) {

    // Add stability data
    let bodyText
    if (gDP(player, 'myRule:canSeeServerSpeedInInfoBook')) {
        const serverSpeed = getStabilityTestResult()
        if (serverSpeed) {
            bodyText = (`${fl(player, 'info.stability.result')}: ${serverSpeed}`)
        } else {
            bodyText = (fl(player, 'info.stability.no_result'))
        }
    }

    // All info options
    UI.dynamicActionFormData(player, {
        character: {
            condition: () => gDP(player, 'hasRegisteredCharacter'),
            icon: 'textures/ui/info/about_character',
            exe: () => {
                const form = new CustomForm(player, player.RPName)

                const gender = player.getProperty('arx:gender')
                let genderLocKey
                if (gender === 1) genderLocKey = 'info.character.male'
                else if (gender === 2) genderLocKey = 'info.character.female'

                // Gender
                if (genderLocKey) {
                    form.label(fl(player, genderLocKey))
                    form.spacer()
                }

                // Height
                form.label(fl(player, 'info.character.height', [gDP(player, 'height', 'Unknown')]))
                form.spacer()
                form.divider()

                // Tastes
                const foodTypes = Object.keys(foodRegistry)
                const allAre0 = foodTypes.every(type => gDP(player, `playerTaste_${type}`, 0) === 0)

                if (allAre0) {
                    form.label(fl(player, 'info.character.tastes.all_are_neutral'))
                }
                else {
                    for (const type of foodTypes) {
                        const value = gDP(player, `playerTaste_${type}`, 0)
                        if (value) form.label(fl(player, `food.taste_var.${value}`) + ' ' + fl(player, `food.type.${type}`).toLowerCase())
                    }
                }
                form.divider()

                // Name (writable)
                const nameO = new ObservableString(player.RPName, { clientWritable: true })
                nameO.subscribe(name => sDP(player, 'name', name))
                form.textField(fl(player, 'info.character.name'), nameO)

                // Back
                form.spacer()
                form.button(fl(player, 'info.character.back'), () => {
                    form.close()
                    infoScreen(player)
                }, { imageDetails: { imagePackId: RELEASE.uuid, imageSrc: 'textures/ui/customUI/back.png?' } })

                form.show()
            }
        },
        quests: {
            condition: () => gDP(player, 'hasRegisteredCharacter'),
            icon: 'textures/ui/info/quests',
            exe: () => questsInfo(player)
        },
        skills: {
            condition: () => gDP(player, 'hasRegisteredCharacter'),
            icon: 'textures/ui/info/about_skills',
            exe: () => XP.showUI(player)
        },
        spells: {
            condition: () => gDP(player, 'hasRegisteredCharacter'),
            icon: 'textures/ui/info/known_spells_book',
            exe: () => knownSpellsBook(player)
        },
        stats: {
            icon: 'textures/ui/info/about_stats',
            exe: () => infoAboutStats(player)
        },
        traits: {
            condition: () => gDP(player, 'hasRegisteredCharacter'),
            icon: 'textures/ui/info/about_traits',
            exe: () => infoAboutTraits(player)
        },
        settings: {
            icon: 'textures/ui/info/options',
            exe: () => arxSettings(player)
        },
        globalSettings: {
            condition: () => isAdmin(player),
            icon: 'textures/ui/info/globalSettings',
            exe: () => arxGlobalSettings(player)
        },
        statistics: {
            icon: 'textures/ui/info/about_statistics',
            exe: () => infoAboutStatistics(player)
        },
        camera: {
            condition: () => gDP(world, 'allowArxCameras') && isAdmin(player),
            icon: 'textures/ui/info/camera',
            exe: () => launchCameraUI(player)
        },
        authors: {
            icon: 'textures/ui/info/about_authors',
            exe: () => infoAboutArxDevs(player)
        },
        devOptions: {
            condition: () => isAdmin(player) && gDP(player, 'myRule:devMode'),
            icon: 'textures/ui/info/devOptions',
            exe: () => simpleDevOptions(player)
        },
    },
        'info',
        {
            body: gDP(player, 'myRule:canSeeServerSpeedInInfoBook') ? bodyText : undefined,
            title: fl(player, "info.title")
        }
    )
} 