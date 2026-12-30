// Arx core manager

// Basic Imports
import { system, world, EntityComponentTypes, EquipmentSlot, MolangVariableMap, EntityHealthComponent, Player } from "@minecraft/server"

import { getScore, setScore } from '../arxLib/scoresOperations'
import { XP } from '../skills'
import { checkForItem } from "../items/checkForItem"
import { uiManager } from "@minecraft/server-ui"
import { getActiveStaffChannel } from '../magic/getActiveStaffChannel'
import { channelRomanNums } from '../magic/channelRomanNums'
import { checkForTrait } from "../traits/traitsOperations"
import { killingTimeAnimDelay, animate_killing_time } from './animate_killing_time'
import { sDP, iDP, gDP } from '../arxLib/dp'
import { acquireTrait } from "../traits/traitsOperations"
import { sendToActionBar, actionBarCoreTick } from './actionBarCore'
import { ambienceCoreTick } from './ambience_core'
import { dynamicLightCoreTick } from './dynamicLightCore'
import { isInBiomeWithTag, musicCoreTick } from './music_core'
import { fl, sl } from "../lang/fetchLocalization"
import { isPlayerCompletelyLoaded } from "../isPlayerCompletelyLoaded"
import { isDay, sleep } from "../arxLib/time"
import { Cache } from "../arxLib/cache"

// Other core parts
import { space } from "../arxLib/3d"
import { Chat, msgFromGuide } from "../chat"
import { getEntityFamilies } from "../_main"
import { NPCManager } from "../npcManager"
import { getItem } from "../items/getItem"
import { EffectStacker } from "../effectStacker"
import { Weight } from "../items/weight"
import { WeaponSkillsSystem } from "../items/weaponSkills"
import { Knockout } from "../knockout"
import { random } from "../arxLib/random"
import { adjustTextLength } from "../arxLib/converters"

/** TO-DO
OPTIONAL overclock: {    <- If this key exists, can overclock, else cannot 
    importance: number, default 0.5 - importance of this part
    type: default | onlyOverclock | oblyDownclock
}
*/

/** Time needed to stop player's heartbeat effects */
const HEARTBEAT_FULL_FADING_TIME_SEC = 20

/**
 * @typedef {object} CoreBlockData
 * @property {Player[]} players - all players
 * @property {Player[]} [playersF] - prefiltered players (only for blocks with preFilterPlayers)
 */

/**
 * @typedef CoreBlock
 * @property {Number} tickSpeed
 * @property {(data: CoreBlockData) => boolean} [condition] - if decalred, coreblock will execute only in condition result is true
 * @property {(p: Player) => boolean} [preFilterPlayers] - if declared, CoreBlockData will have playersF property that means playersFiltered. If no players remained after filtering, core block won't execute.
 * @property {(data: CoreBlockData) => Void} operations - main part of a coreBlock
 * @property {boolean} [isEnabled] - core block status. Sets automatically
 */

/**
 * @type {Record<String, CoreBlock>}
 */
export const coreFramework = {
    // Mcfunction core blocks
    mcf20: {
        tickSpeed: 20,
        operations: () => {
            world.getDimension("minecraft:overworld").runCommand("function core_parts_NAP/20ticks")
        }
    },
    mcf10: {
        tickSpeed: 10,
        operations: () => {
            world.getDimension("minecraft:overworld").runCommand("function core_parts_NAP/10ticks")
        }
    },
    mcf2: {
        tickSpeed: 2,
        operations: () => {
            world.getDimension("minecraft:overworld").runCommand("function core_parts_NAP/2ticks")
        }
    },
    mcf1: {
        tickSpeed: 1,
        operations: () => {
            world.getDimension("minecraft:overworld").runCommand("function core_parts_NAP/core")
        }
    },

    // HUD system
    hud: {
        tickSpeed: 1,
        operations: (data) => {
            for (const player of data.players) {

                // Stress
                const stressLevel = gDP(player, 'stressLevel', 0)
                let stressMsg
                switch (stressLevel) {
                    case -4: stressMsg = '\uE201'.repeat(4); break
                    case -3: stressMsg = '\uE201'.repeat(3); break
                    case -2: stressMsg = '\uE201'.repeat(2); break
                    case -1: stressMsg = '\uE201'; break
                    case 4: stressMsg = '\uE200'.repeat(4); break
                    case 3: stressMsg = '\uE200'.repeat(3); break
                    case 2: stressMsg = '\uE200'.repeat(2); break
                    case 1: stressMsg = '\uE200'; break
                    default: stressMsg = ''
                }
                stressMsg = adjustTextLength(stressMsg, 12, ' ')

                // Mana
                let manaMsg = ''
                const manaDisplayMode = gDP(player, 'myRule:manaDisplayMode')

                if (manaDisplayMode !== 'none') {
                    const manaMax = EffectStacker.get('maxMana').count(player)
                    const manaCurrentRaw = gDP(player, 'mp', 0)
                    const manaCurrent = manaDisplayMode === 'integers' ? Math.floor(manaCurrentRaw) : +manaCurrentRaw.toFixed(1)

                    manaMsg = `\uE2FF${manaCurrent}/§w${manaMax}` // Add empty glyph to the string start to fix number parcing
                }
                manaMsg = adjustTextLength(manaMsg, 40)

                // Mana glyph
                const manaGlyphMsg = manaDisplayMode === 'none' ? ' '.repeat(3) : '\uE10D'


                const result = stressMsg + manaMsg + manaGlyphMsg
                player.onScreenDisplay.setTitle(result)
            }
        }
    },

    // JS core blocks
    // Watchdog system (input)
    watchdog: {
        tickSpeed: 1,
        condition: (data) => data.players.length > 0,
        operations: () => {
            const tick = system.currentTick
            for (const player of world.getPlayers()) {
                setScore(player, 'watchdog', tick)
            }
        }
    },
    // Grass generator
    grassGenerator: {
        condition: () => gDP(world, 'generateGrass'),
        tickSpeed: 100,
        operations: (data) => {
            for (const player of data.players) {
                if (player.dimension.isChunkLoaded(player.location)) player.dimension.spawnEntity('arx:grass_generator_launcher', player.location)
            }
        }
    },
    // Melee fight system
    meleeFightSystem: {
        tickSpeed: 1,
        operations: (data) => {
            for (const player of data.players) {
                // Blocking CD
                if (gDP(player, 'blockingResistanceCD') > 0) {
                    iDP(player, 'blockingResistanceCD', -1)
                    if (gDP(player, 'blockingResistanceCD') === 0) {
                        // CD ended
                        player.triggerEvent('arx:set_default_damage_sensor')
                    }
                }
                if (gDP(player, 'blockingPlayerWasAttacked') > 0) iDP(player, 'blockingPlayerWasAttacked', -1)

                // Attack CD
                let attackCD = player.getDynamicProperty("attackCD")
                // Hard cap: any source (repeated block-break hits etc.) cannot run attackCD away
                if (attackCD > 100) { sDP(player, 'attackCD', 100); attackCD = 100 }
                if (attackCD > 0 || player.getDynamicProperty("prohibit_damage") > 0) {
                    // Attack cd deacreasing
                    if (attackCD > 0) { iDP(player, 'attackCD', -1); attackCD -= 1 }
                    // Block cd deacreasing
                    if (player.getDynamicProperty("prohibit_damage") > 0) iDP(player, 'prohibit_damage', -1)

                    // DISPLAY 
                    let stringToDisplay
                    // Отображаем в тактах
                    if (player.getDynamicProperty("myRule:showAttackCDMode") == 'ticks') {
                        if (player?.getDynamicProperty("prohibit_damage") > 0) stringToDisplay = ` §c${attackCD}`
                        else stringToDisplay = ` ${attackCD}`
                    }
                    // Секундах
                    else if (player.getDynamicProperty("myRule:showAttackCDMode") == 'seconds') {
                        if (player?.getDynamicProperty("prohibit_damage") > 0) stringToDisplay = ` §c${Math.ceil(attackCD / 20)}`
                        else stringToDisplay = ` ${Math.ceil(attackCD / 20)}`
                    }
                    // Дробных долях секунд
                    else if (player.getDynamicProperty("myRule:showAttackCDMode") == 'secondsFloat') {
                        if (player?.getDynamicProperty("prohibit_damage") > 0) stringToDisplay = ` §c${(attackCD / 20).toFixed(1)}`
                        else stringToDisplay = ` ${(attackCD / 20).toFixed(1)}`
                    }
                    // Строкой
                    else if (player.getDynamicProperty("myRule:showAttackCDMode") == 'line') {
                        let damageString = ''
                        if (player?.getDynamicProperty("prohibit_damage") > 0) {
                            for (let i = 0; i < Math.ceil(attackCD / 10); i++) { damageString += '=' }
                            damageString += "§f"
                            stringToDisplay = ` §c${damageString}§f `
                        }
                        else {
                            for (let i = 0; i < Math.ceil(attackCD / 10); i++) { damageString += '-' }
                            damageString += "§f"
                            stringToDisplay = ` ${damageString} `
                        }

                    }
                    sendToActionBar(player, 'attackCD', stringToDisplay, 2)
                }
            }
        }
    },
    // Knockout system
    knockoutSystem: {
        tickSpeed: 1,
        operations: (data) => {
            for (const player of data.players) {
                const isKnocked = player.getProperty('arx:is_knocked')

                // Playing dead status - to actionbar
                if (isKnocked && !player.gDP('respawnDelay') && !player.isRiding) {
                    sendToActionBar(player, 'playingDead', fl(player, 'knockout.playing_dead'), 2)
                }
                // Если мы притворяемся нокнутыми, но начали двигаться
                if (isKnocked && !player.gDP('respawnDelay') && player.isMoving && !player.isRiding) {
                    player.triggerEvent('arx:exit_knockout')
                }

                // Если игрока тащат, и скидывают
                if (player.hasRiders && player.isSneaking) {
                    const carriedPlayer = space.getNearestPlayer(player)
                    // Если игрок не нокнут, а просто поднят
                    if (carriedPlayer.isRiding && carriedPlayer.getProperty('arx:is_knocked') && carriedPlayer.getDynamicProperty('respawnDelay') === 0) {
                        carriedPlayer.runCommand('event entity @s arx:exit_knockout')
                    }
                    if (carriedPlayer && carriedPlayer.isRiding && carriedPlayer.getProperty('arx:is_knocked') === false) {
                        carriedPlayer.runCommand('inputpermission set @s movement enabled');
                    }
                    const rideableComponent = player.getComponent('minecraft:rideable');
                    if (rideableComponent) rideableComponent.ejectRiders()
                }
            }
        }
    },
    // Knockout system
    knockout: {
        tickSpeed: 20,
        operations: async (data) => {
            for (const player of data.players) {
                // respawnDelay - задержка до момента, когда игрок встанет естественным образом
                // reviveDelay - время, пока игрока поднимают. Хранится на нокнутом поднимаемом игроке

                // === Knockout processing ===

                // Выход из нокаута (именно не вставание, а выход из нокаута. Игрок может продолжить лежать и притворяться мертвым)
                if (player.gDP('respawnDelay') < player.gDP('respawnDelayLastPass') && player.gDP('respawnDelay') === 0) {
                    // Разблокировываем движение
                    player.runCommand('inputpermission set @s camera enabled')
                    if (!player.isRiding) { player.runCommand('inputpermission set @s movement enabled') }

                    new Chat.Message(player, 'knockout.end_thought', { contentIsLocalizationKey: true, type: 'thought' }).send()
                    sDP(player, 'speedBoostAfterKnockout', 40)

                    // Очищаем блокировщики слота и снимаем блокировку со всех предметов
                    Knockout.unlockSlots(player)
                }

                // === Revive processing ===

                if (player.getProperty('arx:is_knocked') === false, player.isSneaking) {

                    // Определяем скорость ресанья
                    let reviveSpeedValue = 1
                    if (checkForItem(player, 'Legs', 'arx:amul_revive')) reviveSpeedValue += 2 // Увеличиваем, если есть амуль быстрого воскрешения

                    // Получаем всех игроков поблизости
                    const nearbyPlayers = space.getPlayersInRadius(player, 1.5)

                    // Ресаем
                    for (const nearbyPlayer of nearbyPlayers) {
                        if (nearbyPlayer.getProperty('arx:is_knocked') && !nearbyPlayer.isRiding) {

                            const is_loaded = await isPlayerCompletelyLoaded(nearbyPlayer)

                            if (is_loaded) {
                                iDP(nearbyPlayer, 'reviveDelay', reviveSpeedValue)
                                displayRespawnLine(nearbyPlayer, player) // Отображаем линию воскрешения ресающему
                                displayRespawnLine(nearbyPlayer, nearbyPlayer) // Отображаем линию воскрешения тому кого ресают

                                // Мы воскресили до нужного reviveDelay or more (reviveDelay >= 10)
                                if (nearbyPlayer.getDynamicProperty('reviveDelay') >= 10) {
                                    // Отправляем сообщение поднимаемому
                                    const key = gDP(nearbyPlayer, 'respawnDelay', 0) === 0 ? 'knockout.revived_when_playing_dead' : 'knockout.revived'
                                    new Chat.Message(nearbyPlayer, fl(nearbyPlayer, key, [player.RPName]), { type: 'thought' }).send()
                                    // Отправляем сообщение поднимающему
                                    new Chat.Message(player, fl(player, 'knockout.revived_someone', [nearbyPlayer.RPName]), { type: 'thought' }).send()

                                    // Выставляем данные
                                    sDP(nearbyPlayer, 'respawnDelay', 0)
                                    nearbyPlayer.setProperty("arx:is_knocked", false)
                                    nearbyPlayer.runCommand('event entity @s arx:exit_knockout')
                                }
                            }
                            else {
                                player.sendMessage(`${nearbyPlayer.getDynamicProperty('name')} is still loading...`)
                            }
                        }
                    }
                }

                // Обработка нокнутого игрока
                if (player.getProperty('arx:is_knocked') === true) {
                    // Если нас перестали ресать, то сбрасываем прогресс ресанья
                    {
                        // Получаем всех игроков поблизости
                        const nearbyPlayers = space.getPlayersInRadius(player, 1.5)
                        // Проверяем, есть ли хотя бы один тот, кто ресает
                        let someoneWhoIsHelpingMe = false
                        for (const nearbyPlayer of nearbyPlayers) {
                            if (nearbyPlayer.getProperty('arx:is_knocked') === false, nearbyPlayer.isSneaking) {
                                someoneWhoIsHelpingMe = true
                            }
                        }
                        if (!someoneWhoIsHelpingMe) {
                            sDP(player, 'reviveDelay', 0)
                        }
                    }
                    // Темнеем камеру
                    if (player.getDynamicProperty('respawnDelay') == 6) {
                        player.runCommand('camera @s fade time 0 0 10 color 20 3 3')
                    } else if (player.getDynamicProperty('respawnDelay') > 6) {
                        player.runCommand('camera @s fade time 0 2 0 color 20 3 3')
                    }
                }

                // Обработка переменных
                sDP(player, 'respawnDelayLastPass', player.getDynamicProperty('respawnDelay'))
                if (player.getDynamicProperty('respawnDelay') > 0) {
                    iDP(player, 'respawnDelay', -1)
                }

                // Функия рисования линии респавна
                function displayRespawnLine(playerWhoIsKnocked, playerToDisplay) {
                    const reviveValue = playerWhoIsKnocked.getDynamicProperty('reviveDelay')
                    let resultLine = '§a'
                    for (let i = 0; i < reviveValue; i++) {
                        resultLine += '█ '
                    }
                    sendToActionBar(playerToDisplay, 'respawnLine', resultLine.slice(0, -1), 25) // Выводим, срезая пробел сзади строки
                }
            }
        }
    },
    // Soaking
    soaking: {
        tickSpeed: 1,
        operations: (data) => {
            for (const player of data.players) {
                // Основное намокание задается через DP wetness
                const inBoat = player.ridingOn?.typeId === 'minecraft:boat'

                // Зонт или амулет ненамокания 
                const holdingUmbrella = getItem(player, 'mainhand')?.getTags()?.includes('is_umbrella')
                for (let playerNearUmbrella of space.getPlayersInRadius(player, 1.5, false)) {
                    sDP(playerNearUmbrella, 'someoneCoversWithUmbrella', true)
                }
                const antiRainAmul = checkForItem(player, 'Legs', 'arx:amul_sapphire')

                // Намокаем или сохнем, зависимо от ситуации
                let wetness = player.getDynamicProperty('wetness') ?? 0
                // В воде
                if (player.isInWater && !inBoat) wetness += 10
                // Под дождём
                else if (player.isInRain && !antiRainAmul && !holdingUmbrella && !player.isUnderground && !player.getDynamicProperty('someoneCoversWithUmbrella')) wetness += 1
                // Высыхание в аду
                else if (player.dimension.id === 'minecraft:nether') wetness -= 4
                // Высыхание
                else wetness -= 1

                // Обрабатываем границы намокания
                if (wetness > 600) wetness = 600
                if (wetness < 0) wetness = 0

                // Отбражение
                if (wetness > 0) {
                    let waterIcons = wetness < 200 ? "" : wetness < 400 ? "" : ""
                    sendToActionBar(player, 'wetness', waterIcons, 2)
                }

                // Партиклы
                if (wetness > 0) {
                    for (let i = 0; i < Math.random() * 7; i++) {
                        player.dimension.spawnParticle('arx:arx_water_splash_particle', { x: player.location.x + (Math.random() - 0.5) * 0.4, y: player.location.y + (Math.random() - 0.5) * 0.4, z: player.location.z + (Math.random() - 0.5) * 0.4 })
                    }
                }

                // В самом конце
                sDP(player, 'wetness', wetness)
                sDP(player, 'someoneCoversWithUmbrella', false)
            }
        }
    },
    wateringCropsBySoaking: {
        tickSpeed: 80,
        preFilterPlayers: p => p.gDP('wetness', 0) > 0,
        operations: (data) => {
            for (const player of data.playersF) {
                const blocksBelow = player.getAllBlocksStandingOn().filter(b => b.typeId === 'minecraft:farmland')
                for (const b of blocksBelow) {
                    const moisturing = b.permutation.getState('moisturized_amount') // 0 - 7 inclusive
                    if (moisturing < 7) {
                        b.setPermutation(b.permutation.withState('moisturized_amount', moisturing + 1))
                    }
                }
            }
        }
    },
    // Autoclicker tracker
    autoclickerTracker: {
        tickSpeed: 2,
        condition: () => gDP(world, 'anticheat'),
        operations: (data) => {
            for (const player of data.players) {
                const clicks = player.getDynamicProperty('anticheat:autoclick_tracker')
                if (clicks > 0) {
                    if (clicks > 2) {
                        console.warn(`${player.name} имеет подозрителькую скорость клика: ${clicks}/0.1сек`)
                    }
                    sDP(player, 'anticheat:autoclick_tracker', 0)
                }
            }
        }
    },
    // Hypersynergy Amulet CD
    hypersynergyAmulCd: {
        tickSpeed: 2,
        preFilterPlayers: p => gDP(p, 'amul_hypersynergyCD'),
        operations: (data) => {
            for (const player of data.playersF) {
                if (gDP(player, 'amul_hypersynergyCD') === 1) {
                    player.runCommand('playsound tick @s ~ ~ ~')
                }
                iDP(player, 'amul_hypersynergyCD', -1)
            }
        }
    },
    // Distance travelled
    distanceTravelled: {
        tickSpeed: 5,
        preFilterPlayers: p => p.isMoving && p.getGameMode() !== 'Creative' && p.getGameMode() !== 'Spectator',
        operations: (data) => {
            for (const p of data.playersF) {
                iDP(p, "statistics:distance", 1.04 * (gDP(p, 'speedPower') / 100))
            }
        }
    },
    // Heartbeat 
    heartbeat: {
        tickSpeed: 16,
        preFilterPlayers: p => p.wellness < 0.5 && p.heartBeatFading < HEARTBEAT_FULL_FADING_TIME_SEC,
        operations: (data) => {
            for (const player of data.playersF) {
                /** 1 - full loudness, 0 - no sound */
                const clearnessFactor = 1 - player.heartBeatFading / HEARTBEAT_FULL_FADING_TIME_SEC
                const wellness = player.wellness
                const loudness = (0.1 / wellness) * clearnessFactor
                const pitch = 0.9 + (1.1 - 0.9) * Math.random()
                const rotationPower = (0.02 / wellness) * clearnessFactor

                player.runCommand(`playsound heartbeat.default @s ~ ~ ~ ${loudness} ${pitch}`)
                const camCommand = `camerashake add @s ${rotationPower} 0.1 positional`

                // Shake can twice
                player.runCommand(camCommand)
                system.runTimeout(() => {
                    if (player.isValid) player.runCommand(camCommand)
                }, 5)
                player.heartBeatFading++
            }
        }
    },
    // Torch Particles 
    torchParicles: {
        tickSpeed: 10,
        preFilterPlayers: p => torchIds.includes(getItem(p, 'mainhand')?.typeId),
        operations: (data) => {
            for (const p of data.playersF) {
                p.runCommand('execute positioned ~ ~1.9 ~ run particle minecraft:basic_smoke_particle ^-0.3 ^0 ^0.4')
            }
        }
    },
    // Time (different time counter systems)
    time: {
        tickSpeed: 20,
        operations: (data) => {
            // Every player's time
            for (const player of data.players) {
                // Playtime (doesn't depend on character existance)
                {
                    // Seconds
                    const currentSec = iDP(player, 'statistics:play_time_sec')
                    // Minute passed
                    if (currentSec === 60) {
                        sDP(player, 'statistics:play_time_sec', 0)
                        const currentMin = iDP(player, 'statistics:play_time_min')
                        // Hour passed
                        if (currentMin === 60) {
                            sDP(player, 'statistics:play_time_min', 0)
                            iDP(player, 'statistics:play_time_h')
                        }
                    }
                }
                // Character lifetime
                if (gDP(player, 'hasRegisteredCharacter')) iDP(player, 'characterLifeSec')
            }
        }
    },
    // Remove magic belt lamps
    removeMagicBeltLamps: {
        tickSpeed: 20,
        operations: (data) => {
            for (const player of data.players) {
                if (!player.getDynamicProperty('allowArchilight')) {
                    player.runCommand('clear @s arx:archilight')
                }
                if (!player.getDynamicProperty('allowMagilight')) {
                    player.runCommand('clear @s arx:magilight')
                }
            }
        }
    },
    // Stress - happiness system
    stress: {
        tickSpeed: 20,
        preFilterPlayers: p => !gDP(p, 'respawnDelay'),
        operations: (data) => {
            for (const player of data.playersF) {
                // Заводим JS переменные
                let stress = player.getDynamicProperty('stress') // Стресс
                let stressLevel = player.getDynamicProperty('stressLevel') // Уровень стресса
                let stressDynamic = player.getDynamicProperty('stressDynamic') // Корректирующая динамика

                // Случайные события
                const goodTimesProb = (checkForTrait(player, 'skilled_fisherman') && checkForItem(player, 'mainhand', 'minecraft:fishing_rod')) ? 0.0002 : 0.0001
                const stressBonus = checkForTrait(player, 'indifference') ? 1500 : 750
                if (Math.random() < goodTimesProb) {
                    player.sendMessage(' Вы вспомнили хорошие времена. Это подняло ваше настроение.')
                    stress -= stressBonus;
                } else if (Math.random() < 0.0001 && !checkForTrait(player, 'inflexible')) {
                    player.sendMessage(' Вы вспомнили плохие времена. Это испортило ваше настроение.')
                    stress += stressBonus;
                }

                // Чилл в водичке
                if (checkForTrait(player, 'water_lover') && player.isInWater) { stress -= 3 }
                // Депрессия в водичке
                if (checkForTrait(player, 'aquaphobe') && player.isInWater) { stress += 3 }

                // Стресс при низком здоровье
                if (player.wellness < 0.25) stress += 25
                else if (player.wellness < 0.5) stress += 8

                // Падение стресса к нейтральным значениям
                const decreaseValue = checkForTrait(player, 'kind') ? stress / 750 : stress / 1000
                if (stress > 800) stress -= decreaseValue // Если стресс высокий, падение ускорено.
                else if (stress < -800) stress += 1

                // Черта манипулятор
                if (checkForTrait(player, 'manipulator')) {
                    const playersNearManipulator = space.getPlayersInRadius(player, 8, false)
                    for (let playerNearManipulator of playersNearManipulator) {
                        iDP(playerNearManipulator, 'stress')
                        iDP(player, 'stress', -1)
                    }
                }

                // Черта харизматик
                if (checkForTrait(player, 'charismatic')) {
                    const playersNearCharismatic = space.getPlayersInRadius(player, 8, false)
                    for (let playerNearCharismatic of playersNearCharismatic) {
                        iDP(playerNearCharismatic, 'stress', -2)
                    }
                }

                // Черта общительный
                if (checkForTrait(player, 'communicative')) {
                    const increaseValue = space.getPlayersInRadius(player, 8, false).length === 0 ? 2 : -2
                    iDP(player, 'stress', increaseValue)
                }

                // Черта страх темноты
                if (checkForTrait(player, 'nodarkness') && player.lightLevel < 6) {
                    iDP(player, 'stress', 5)
                }

                // Черта страх глубин
                if (checkForTrait(player, 'nomines') && player.location.y < 0) {
                    iDP(player, 'stress', 5)
                }

                // Корректирующая динамика
                {
                    // Вычисление переменной от текущего стресса
                    stressDynamic += stress / 8000

                    // Угасание перменной
                    if (stressDynamic > 0) { stressDynamic -= 0.1 }
                    else if (stressDynamic < 0) { stressDynamic += 0.1 }

                    // Границы
                    const stressDynamicLimit = 30
                    if (stressDynamic > stressDynamicLimit) { stressDynamic = stressDynamicLimit }
                    else if (stressDynamic < -stressDynamicLimit) { stressDynamic = -stressDynamicLimit }

                    // Воздействие на стресс
                    stress -= stressDynamic
                }

                // Границы стресса
                const stressLimit = 5000
                if (stress > stressLimit) { stress = stressLimit }
                else if (stress < -stressLimit) { stress = -stressLimit }

                // Определяем уровень стресса
                if (stress < -3500) stressLevel = -4;
                else if (stress < -2500) stressLevel = -3;
                else if (stress < -1500) stressLevel = -2;
                else if (stress < -500) stressLevel = -1;
                else if (stress <= 500) stressLevel = 0;
                else if (stress <= 1500) stressLevel = 1;
                else if (stress <= 2500) stressLevel = 2;
                else if (stress <= 3500) stressLevel = 3;
                else {
                    stressLevel = 4
                    // Выдаем черту, если под стрессом
                    const traitRand = Math.random()

                    let traitProbability = 0.0025
                    if (checkForTrait(player, 'unstable')) traitProbability *= 2

                    if (traitRand < traitProbability) {
                        acquireTrait(player, [2, 3, 4])
                    }
                }

                // Say to player
                let stressLevelOld = gDP(player, 'stressLevel', 0)
                if (stressLevelOld != stressLevel) {

                    const stressLevelAbs = Math.abs(stressLevel)

                    const word1 = stressLevelOld < stressLevel ? fl(player, 'stress.on_level_change.worse') : fl(player, 'stress.on_level_change.better')
                    const icon = stressLevel > 0 ? '' : stressLevel === 0 ? '' : ''
                    const iconRepeated = icon.repeat(stressLevelAbs != 0 ? stressLevelAbs : 1)

                    new Chat.Message(player, fl(player, 'stress.on_level_change.wrapper', [iconRepeated, word1]), { type: 'thought' }).send()
                }

                // Записываем полученные переменные в DP
                sDP(player, 'stress', stress) // Стресс
                sDP(player, 'stressLevel', stressLevel) // Уровень стресса
                sDP(player, 'stressDynamic', stressDynamic) // Корректирующая динамика
            }
        }
    },
    // Animate killing time
    animKillingTime: {
        tickSpeed: 20,
        operations: (data) => {
            for (const player of data.players) {
                // If the player moves, set CD before animation to max value (= killingTimeAnimDelay)
                if (player.isMoving) sDP(player, 'KACD', killingTimeAnimDelay) // KACD == Killing Animation Cool Down
                // Else (player isn't moving)
                else {
                    iDP(player, 'KACD', -1)
                }

                if (gDP(player, 'KACD') <= 0) {
                    animate_killing_time(player)
                    sDP(player, 'KACD', killingTimeAnimDelay)
                }
            }
        }
    },
    // Fogs
    fogs: {
        condition: () => gDP(world, 'enableFogs') !== false,
        tickSpeed: 20,
        operations: (data) => {
            for (const player of data.players) {
                // Уменьшение no_fog
                if (getScore(player, "no_fog") > 0) {
                    player.runCommand('scoreboard players add @s no_fog -1')
                }

                // Снятие туманов
                player.runCommand(`fog @s remove "redglasses_fog"`)
                player.runCommand(`fog @s remove "night_vision_device_fog"`)
                player.runCommand(`fog @s remove "default"`)
                player.runCommand(`fog @s remove "night"`)
                player.runCommand(`fog @s remove "nightbright"`)
                player.runCommand(`fog @s remove "true_demon"`)
                player.runCommand(`fog @s remove "mines"`)

                //Установка туманов
                // Если у игрока сняты туманы 
                if (getScore(player, 'no_fog') > 0) {
                    player.runCommand(`fog @s push minecraft:fog_default "default"`)
                }
                // Шахты
                else if (player.location.y < 55) {
                    player.runCommand(`fog @s push arx:mine_fog "mines"`)
                }

                // Прибор ночного зрения
                else if (player.hasTag('electrical_engineering_available') && checkForItem(player, 'helmet', 'arx:night_vision_device')) {
                    player.runCommand(`fog @s push arx:pnv_fog "night_vision_device_fog"`)
                }
                // Очки
                else if (checkForItem(player, 'helmet', 'arx:glasses_red')) {
                    player.runCommand(`fog @s push arx:redglasses_fog "redglasses_fog"`)
                }
                // Амулет тера крысы
                else if (checkForItem(player, 'Legs', 'arx:amul_demon_essence')) {
                    player.runCommand(`fog @s push arx:true_demon_fog "true_demon"`)
                }

                // Поверхность, ночь (рядом с источником света)
                else if (player.location.y > 54 && !isDay() && player.lightLevel < 6) {
                    player.runCommand(`fog @s push arx:overworld_night_fog "night"`)
                }
                // Поверхность, ночь (далеко от источника света)
                else if (player.location.y > 54 && !isDay() && !player.lightLevel < 6) {
                    player.runCommand(`fog @s push arx:overworld_night_bright_fog "nightbright"`)
                }
            }
        }
    },
    // Temperature
    temperature: {
        tickSpeed: 20,
        preFilterPlayers: p => !['Creative', 'Spectator'].includes(p.getGameMode()) && gDP(p, 'hasRegisteredCharacter'),
        operations: (data) => {
            for (const player of data.playersF) {
                let freezing = player.getDynamicProperty('freezing')

                // Определяем блокировку холода
                let blockFreezing = false
                if (player.getDynamicProperty('freezingBlockByPotion') > 0) (blockFreezing = true)
                if (checkForItem(player, "legs", "arx:snow_bars_scarf") && !checkForItem(player, "chest", undefined)) (blockFreezing = true)
                if (player.getDynamicProperty('respawnDelay') > 0) { blockFreezing = true }
                if (player.hasTag('heating_by_heater_block_activate')) { blockFreezing = true }

                // Увеличение холода
                if (isInBiomeWithTag(player, ['frozen', 'cold'], 'any') && !blockFreezing) { freezing += 1 }
                // Увеличение жары
                else if (player.dimension.id === 'minecraft:nether' && player.getDynamicProperty('heatingBlockByPotion') == 0 && player.getDynamicProperty('heatingBlockByScroll') == 0) { freezing -= 1 }
                // Уменьшение значений
                else if (freezing > 12) { freezing -= 10 }
                else if (freezing > 0) { freezing -= 1 }
                else if (freezing < -12) { freezing += 10 }
                else if (freezing < 0) { freezing += 1 }

                // Отображение
                if (freezing != 0) {
                    let numOfSymbols = (Math.ceil(Math.abs(freezing) / 10))
                    if (numOfSymbols > 5) { numOfSymbols = 5 }



                    const typeSymbol = freezing > 0 ? "" : ""
                    const message = freezing > 0 ? ` §b${fl(p, 'temperature.freezing')}§f ` : ` §c${fl(p, 'temperature.hot')}§f `

                    let symbolLine = ''
                    for (let i = 0; i < numOfSymbols; i++) {
                        symbolLine += typeSymbol
                    }

                    const resultLine = symbolLine + message + symbolLine

                    sendToActionBar(player, 'freezing', resultLine, 20)
                }

                // Урон
                const damageType = freezing > 0 ? 'freezing' : 'fire'

                // Можно ли вообще нанести урон
                const freezingAbs = Math.abs(freezing)
                if (freezingAbs > 20) {
                    if (random.percent(freezingAbs)) {
                        player.runCommand(`damage @s 1 ${damageType}`)
                    }
                }

                sDP(player, 'freezing', freezing)
            }
        }
    },
    // Passive bleeding
    bleeding: {
        tickSpeed: 20,
        preFilterPlayers: p => p.wellness < 0.5,
        operations: (data) => {
            for (const player of data.playersF) {
                const particleLoc = player.getHeadLocation()
                const molang = new MolangVariableMap()
                const hitDirection = { x: 0, y: 0, z: 0 }
                molang.setVector3('variable.direction', hitDirection); molang.setFloat('variable.count', 0.33)

                if (player.wellness < 0.5 && Math.random() > 0.6) {
                    player.dimension.spawnParticle('arx:blood_drop_bright', particleLoc, molang)
                }
                if (player.wellness < 0.25) {
                    player.dimension.spawnParticle('arx:blood_drop_bright', particleLoc, molang)
                }
            }
        }
    },
    // Improve skills
    skills: {
        tickSpeed: 20,
        operations: (data) => {
            for (const player of data.players) {
                // Fortitude (anti-AFK: XP fades to 0 over 30 s of continuous low HP; resets when healed above 0.5)
                {
                    const inFortitudeZone = player.wellness < 0.5
                    const fadeKey = 'fortitudeFade'
                    if (!inFortitudeZone) {
                        sDP(player, fadeKey, 0)
                    } else {
                        const t = Math.min(30, (gDP(player, fadeKey, 0) ?? 0) + 1)
                        sDP(player, fadeKey, t)
                        const fade = Math.max(0, 1 - t / 30)
                        if (fade > 0) {
                            XP.increaseSkillProgress(player, 'fortitude', Math.round((player.wellness < 0.25 ? 8 : 3) * fade * 100) / 100)
                        }
                    }
                }
                // Прокачка навыков, связанных с движением
                if (player.isMoving && !player.isRiding) {
                    if (player.getDynamicProperty('overLoading') > 0) {
                        XP.increaseSkillProgress(player, "endurance", 1)
                    }
                    else if (player.isInWater) {
                        XP.increaseSkillProgress(player, 'swimming', 10)
                    }
                    else {
                        XP.increaseSkillProgress(player, "running", 0.5)
                    }
                }
            }
        }
    },
    // Beacon spell
    beaconSpell: {
        tickSpeed: 20,
        preFilterPlayers: p => gDP(p, 'magicBeacon') > 0,
        operations: (data) => {
            for (const player of data.playersF) {
                iDP(player, 'magicBeacon', -1)
                if (!gDP(player, 'magicBeacon')) {
                    const entities = player.dimension.getEntities()
                    for (const entity of entities) {
                        if (entity.typeId === 'arx:magic_beacon' && entity.hasTag(player.name)) {
                            player.runCommand('particle arx:portal_fog')
                            player.teleport(entity.location)
                            player.runCommand('camera @s fade time 0 0 1 color 200 0 150')
                            player.runCommand('event entity @e[type=arx:magic_beacon, r = 0.1] arx:suicide')
                            system.run(() => {
                                player.runCommand("playsound spell.beacon @a ~ ~ ~")
                                player.runCommand('particle arx:portal_fog')
                                player.runCommand("camerashake add @a[r=8] 1 0.1")
                            })
                            break
                        }
                    }
                }
                else if (player.getDynamicProperty('magicBeacon') < 4) {
                    player.runCommand('playsound tick @s ~ ~ ~')
                    const entities = player.dimension.getEntities()
                    for (const entity of entities) {
                        if (entity.typeId === 'arx:magic_beacon' && entity.hasTag(player.name)) {
                            entity.runCommand('particle arx:beacon_fog ~ ~ ~')
                            break
                        }
                    }
                }
            }
        }
    },
    // No character
    noCharacter: {
        tickSpeed: 20,
        preFilterPlayers: p => !gDP(p, 'hasRegisteredCharacter'),
        operations: (data) => {
            for (const player of data.playersF) {
                player.addEffect('regeneration', 40, { amplifier: 255, showParticles: false })
                player.addEffect('saturation', 40, { amplifier: 255, showParticles: false })
            }
        }
    },
    // Decrease DPs
    decreaseDPs: {
        tickSpeed: 20,
        operations: (data) => {
            for (const player of data.players) {
                // Уменьшение DP из dynamicPropertiesToDecrease
                for (const dp in dynamicPropertiesToDecrease) {
                    const currentValue = gDP(player, dp)

                    if (currentValue > 0) {
                        if (currentValue === 1 && dynamicPropertiesToDecrease[dp]) {
                            dynamicPropertiesToDecrease[dp](player)
                        }

                        iDP(player, dp, -1)
                    }
                }
            }
        }
    },


    // Stats calculations
    // Weight Analysis
    weightAnalysis: {
        tickSpeed: 60,
        operations: (data) => {
            for (const player of data.players) Weight.recount(player)
        }
    },
    // Overload status in actionbar (  + unreduced load/max fraction while overloaded)
    overloadStatus: {
        tickSpeed: 10,
        preFilterPlayers: p => !!gDP(p, 'overLoading'),
        operations: (data) => {
            for (const player of data.playersF) {
                const load = gDP(player, 'weightLoading') ?? 0
                const max = gDP(player, 'weighLimit') ?? 1
                sendToActionBar(player, 'overloadStatus', `\uE101 §c${load}§f/${max}`, 2)
            }
        }
    },
    // Mana calculation
    manaCalc: {
        tickSpeed: 2,
        operations: (data) => {
            for (const player of data.players) {

                const mpRegenPower = EffectStacker.get('manaRegeneration').count(player)
                sDP(player, "mpRegenPower", mpRegenPower)

                const maxMp = EffectStacker.get('maxMana').count(player)
                sDP(player, "maxMp", maxMp)

                // Макс мана отрицательна
                if (maxMp < 0 || gDP(player, 'mp') < 0) {
                    sDP(player, 'mp', 0)
                }
                // Регенерируем
                else if (gDP(player, 'mp') < maxMp) {
                    // Реген маны
                    if (mpRegenPower > 0) {
                        iDP(player, "mp", mpRegenPower / 10)
                    }
                    // Если нам надо плавно накопить ману от зелий
                    const smoothAccrue = gDP(player, 'MPSmoothAccrue')
                    if (smoothAccrue > 0) {
                        if (smoothAccrue > 2) {
                            iDP(player, "mp", 3)
                            iDP(player, 'MPSmoothAccrue', -3)
                        }
                        else {
                            iDP(player, "mp", smoothAccrue)
                            iDP(player, 'MPSmoothAccrue', -smoothAccrue)
                        }
                    }
                    displayMPAndAdjacent(player)
                }
                // Mana > max mana
                else if (gDP(player, 'mp') > maxMp) { // Маны больше чем надо
                    sDP(player, 'mp', maxMp)
                    sDP(player, 'MPSmoothAccrue', 0)
                    displayMPAndAdjacent(player)
                }
                // Mana == max mana
                else {
                    sDP(player, 'MPSmoothAccrue', 0)

                    const item = getItem(player, 'mainhand')
                    const itemTags = item?.getTags()

                    if (['is_staff', 'is_wand', 'is_rune'].some(tag => itemTags?.includes(tag)) ||
                        item?.typeId?.startsWith('arx:amul_hypersynergy')) {
                        displayMPAndAdjacent(player)
                    }
                }
            }
        }
    },
    // Speed calculation
    speedCalc: {
        tickSpeed: 2,
        operations: (data) => {
            for (const player of data.players) {
                let speedPower = EffectStacker.get('speed').count(player)

                // Скорость - реализация
                if (speedPower && player.getDynamicProperty("speedPower") != speedPower) {
                    const movementComponent = movementComponentCache.get(player, () => player.getComponent("minecraft:movement"))
                    movementComponent.setCurrentValue(speedPower / 1000)
                    sDP(player, "speedPower", speedPower)
                }
            }
        }
    },
    // Max HP calculation
    hpCalc: {
        tickSpeed: 10,
        operations: (data) => {
            for (const player of data.players) {
                let maxHP = EffectStacker.get('maxHP').count(player)
                player.triggerEvent(`arx:set_${maxHP}_hp`)
            }
        }
    },
    // Jump boost calculation
    jumpCalc: {
        tickSpeed: 10,
        operations: (data) => {
            for (const player of data.players) {
                let jumpPower = EffectStacker.get('jumpBoost').count(player)
                sDP(player, "jumpPower", jumpPower)

                if (jumpPower === 0) return
                player.addEffect('jump_boost', 20, { amplifier: jumpPower - 1, showParticles: false })
            }
        }
    },
    // Ranged weapons accuracy calculation
    accuracyCalc: {
        tickSpeed: 10,
        operations: (data) => {
            for (const player of data.players) {
                let rangedAttackAccuracy = EffectStacker.get('rangedAccuracy').count(player)

                player.setProperty("arx:ranged_attack_accuracy", rangedAttackAccuracy)
            }
        }
    },
    // Digging speed calculation
    diggingCalc: {
        tickSpeed: 20,
        operations: (data) => {
            for (const player of data.players) {
                let diggingSpeed = 0

                if (player.getProperty('arx:is_knocked')) diggingSpeed -= 255

                // Штраф от намокания
                if (player.getDynamicProperty('wetness') > 200) diggingSpeed -= 1
                if (player.getDynamicProperty('wetness') > 400) diggingSpeed -= 1

                // Нормализуем
                if (diggingSpeed < -255) diggingSpeed = -255
                if (diggingSpeed > 255) diggingSpeed = 255

                // Implement
                if (diggingSpeed < 0) player.addEffect('mining_fatigue', 40, { amplifier: Math.abs(diggingSpeed), showParticles: false })
                if (diggingSpeed > 0) player.addEffect('haste', 40, { amplifier: diggingSpeed, showParticles: false })
            }
        }
    },

    // Traits
    // Schizophrenia 
    schizophrenia: {
        tickSpeed: 20,
        preFilterPlayers: p => checkForTrait(p, 'schizophrenic') && !player.getProperty('arx:is_knocked'),
        operations: (data) => {
            for (const player of data.playersF) {
                if (Math.random() < 0.01) {
                    let sound
                    const rand = Math.floor(Math.random() * 10)
                    switch (rand) {
                        case 0: sound = 'mob.chicken.say'; break
                        case 1: sound = 'random.explode'; break
                        case 2: sound = 'random.orb'; break
                        case 3: sound = 'random.eat'; break
                        case 4: sound = 'random.chestopen'; break
                        case 5: sound = 'random.break'; break
                        case 6: sound = 'random.door_close'; break
                        case 7: sound = 'random.click'; break
                        case 8: sound = 'fire.fire'; break
                        case 9: sound = 'ambient.weather.lightning.impact'; break
                    }
                    player.runCommand(`playsound ${sound} @s ~${Math.floor(Math.random() * 17) - 8} ~${Math.floor(Math.random() * 5) - 2} ~${Math.floor(Math.random() * 17) - 8}`)
                }
            }
        }
    },
    // Impulsive paranoid
    impulsive_par: {
        tickSpeed: 20,
        preFilterPlayers: p => checkForTrait(p, 'impulsive_par') && !p.getProperty('arx:is_knocked'),
        operations: (data) => {
            for (const player of data.playersF) {
                if (Math.random() < 0.015) {
                    const playersNearImpulsivePar = space.getPlayersInRadius(player, 3, false)
                    const strength = Math.max(EffectStacker.get('basicStrength').count(player), 1)
                    if (playersNearImpulsivePar.length > 0) {
                        const playerNearImpulsivePar = playersNearImpulsivePar[Math.floor(Math.random() * playersNearImpulsivePar.length)]
                        playerNearImpulsivePar.applyDamage(strength, { damagingEntity: player, cause: 'entityAttack' })
                        player.sendMessage(`§cВы непроизвольно пытаетесь ударить всех подряд, под ваши взмахи попадает ${playerNearImpulsivePar.getDynamicProperty('name')}`)
                        player.runCommand('playanimation @s animation.player.break_limb')
                        playerNearImpulsivePar.sendMessage(`§c${player.getDynamicProperty('name')} как-то странно пытается меня ударить!`)
                    }
                }
            }
        }
    },
    // Paranoid masochist 
    paranoidMasochist: {
        preFilterPlayers: p => checkForTrait(p, 'paranoid_mas') && !player.getProperty('arx:is_knocked'),
        tickSpeed: 20,
        operations: (data) => {
            for (const player of data.playersF) {
                if (Math.random() < 0.002 && !player.getProperty('arx:is_knocked')) {
                    player.applyDamage(Math.ceil(Math.random() * 3))
                    player.sendMessage('§cВы причиняете себе боль, но вам это нравится')
                    iDP(player, "stress", -100)
                }
            }
        }
    },

    // Mini-core modules (tick logic only; launched here)
    ambience: {
        condition: () => gDP(world, 'enableAmbienceCore') !== false,
        tickSpeed: 40,
        operations: ambienceCoreTick,
    },
    dynamicLight: {
        tickSpeed: 1,
        operations: dynamicLightCoreTick,
    },
    music: {
        tickSpeed: 20,
        operations: musicCoreTick,
    },
    actionBar: {
        tickSpeed: 1,
        operations: actionBarCoreTick,
    },

    // Remove property player.isEmotingViaArxCommand
    animationTagListener: {
        tickSpeed: 2,
        preFilterPlayers: p => p.isEmotingViaArxCommand && p.isMoving,
        operations: (data) => {
            for (const p of data.playersF) {
                p.isEmotingViaArxCommand = false
            }
        },
    },

    despawnNightMobs: {
        tickSpeed: 60,
        condition: () => isDay(),
        operations: () => {
            const d = world.getDimension('minecraft:overworld')
            for (const entity of d.getEntities()) {
                if (getEntityFamilies(entity).includes('despawn_as_ghost') && entity.dimension.isChunkLoaded(entity.location)) {
                    for (let i = 0; i < 3; i++) {
                        d.spawnParticle('arx:rat_ghost_despawn', { x: entity.location.x, y: entity.location.y + 1.5, z: entity.location.z })
                        d.playSound('undemon', entity.location)
                        entity.triggerEvent('arx:despawn_as_ghost')
                    }
                }
            }
        }
    },

    robbingDistanceListener: {
        tickSpeed: 20,
        preFilterPlayers: p => p.gDP('isRobbingRightNow'),
        operations: (data) => {
            for (const player of data.playersF) {
                let victimArray = space.getPlayersInRadius(player, 2.5, false).filter(p => p.id === player.gDP('robbingTargetID'))

                if (victimArray.length === 0) {
                    uiManager.closeAllForms(player)
                    player.sDP('isRobbingRightNow', false)
                    player.sDP('robbingTargetID', undefined)
                }
            }
        }
    },

    freezedDynamicNPCs: {
        tickSpeed: 60,
        condition: () => { return world.gDP(NPCManager.Freeze.freezedEntitiesDp, []).length > 0 },
        operations: () => {
            for (const e of world.getEntitiesInAllDimensions()) {
                // The entity is freezed, unfreeze
                if (e && e.isValid && NPCManager.Freeze.getFreezeStatus(e) && e.dimension.isChunkLoaded(e.location)) {
                    NPCManager.Freeze.unfreeze(e)
                }
            }
        }
    },

    smallHeadSpellImplementation: {
        tickSpeed: 20,
        preFilterPlayers: (p) => gDP(p, 'spellOfSmallHead'),
        operations: (data) => {
            for (const p of data.playersF) {
                p.runCommand('playanimation @s animation.player.invisible_head')
            }
        }
    },

    adrenalineWSkillTitle: {
        tickSpeed: 10,
        preFilterPlayers: (p) => {
            const item = getItem(p, 'mainhand')
            if (WeaponSkillsSystem.api.hasSkill(item, 'adrenaline')
                && p.wellness < WeaponSkillsSystem.api.getArgValues(item, 'adrenaline').healthThresholdPercent / 100) return true
        },
        operations: (data) => {
            for (const p of data.playersF) sendToActionBar(p, 'adrenaline', '§cADRENALINE', 30)
        }
    },

    beautifulWSKillEffect: {
        tickSpeed: 20,
        preFilterPlayers: (p) => WeaponSkillsSystem.api.hasSkill(getItem(p, 'mainhand'), 'beautiful'),
        operations: (data) => {
            for (const p of data.playersF) iDP(p, 'stress', -WeaponSkillsSystem.api.getArgValues(getItem(p, 'mainhand'), 'beautiful').happinessBuffPerSec)
        }
    },

    explosiveWSKillTitle: {
        tickSpeed: 10,
        preFilterPlayers: (p) => WeaponSkillsSystem.api.hasSkill(getItem(p, 'mainhand'), 'explosive') && !gDP(p, 'explosiveWSkillCD'),
        operations: (data) => {
            for (const p of data.playersF) sendToActionBar(p, 'adrenaline', '§cExplosion READY', 30)
        }
    },

    invisibleWSKillTitle: {
        tickSpeed: 10,
        preFilterPlayers: (p) => WeaponSkillsSystem.api.hasSkill(getItem(p, 'mainhand'), 'invisible') && !gDP(p, 'invisibleWSkillCD'),
        operations: (data) => {
            for (const p of data.playersF) sendToActionBar(p, 'invisibleWSkill', '§7Invisibility READY', 30)
        }
    },

    killingMachineWSKillTitle: {
        tickSpeed: 4,
        preFilterPlayers: (p) => WeaponSkillsSystem.api.hasSkill(getItem(p, 'mainhand'), 'killingMachine') && gDP(p, 'killingMachineWSkill'),
        operations: (data) => {
            for (const p of data.playersF) {
                const isBright = !!p.killingMachineIsBright
                const color = isBright ? '§c' : '§4'
                p.killingMachineIsBright = !isBright
                sendToActionBar(p, 'killingMachine', color + 'KILLING MACHINE', 30)
            }
        }
    },
}

/** Счётчик ошибок operations() по ключам coreFramework (для dev UI) */
export const coreErrorCounts = {}
/** Object with core ping */
export const corePing = {}

// =====================
// === Core Launcher === 
// =====================
world.afterEvents.worldLoad.subscribe(async () => {
    const errorName = `[§dCoreError§r]`
    try {

        // Ping checker
        let startTime = 0
        let endTime = 0


        // Wait for world to be ready
        let worldIsLoaded = false
        while (!worldIsLoaded) {
            if (world.getPlayers().length > 0) worldIsLoaded = true
            await sleep(1)
        }

        system.runInterval(async () => { // Every tick

            // Create data (to pass it into core blocks)
            /** @type {CoreBlockData} */
            let data = {
                players: world.getPlayers().filter(p => p.currentHP !== 0)
            }

            // Launch core parts
            for (const key in coreFramework) {

                const coreBlock = coreFramework[key] // Get CoreFramework value
                // Tick check
                const tick = system.currentTick
                if (tick % coreBlock['tickSpeed'] === 0) {

                    // Check start ms
                    startTime = new Date()

                    // Condition check
                    let canExecute = true

                    if ('condition' in coreBlock) {
                        try {
                            canExecute = coreBlock.condition(data)
                        }
                        catch (err) {
                            console.error(`${errorName}: Condition check internal error: ${err.stack}${err}`)
                            canExecute = false
                        }
                    }

                    // Pre-filter players
                    if ('preFilterPlayers' in coreBlock) {
                        try {
                            data.playersF = data.players.filter(coreBlock.preFilterPlayers)
                        }
                        catch (err) {
                            console.error(`${errorName}: Players pre-filter internal error: ${err.stack}${err}`)
                            data.playersF = []
                            canExecute = false
                        }
                        if (data.playersF.length === 0) canExecute = false
                    }

                    coreBlock.isEnabled = canExecute

                    if (canExecute) {
                        try {
                            coreBlock.operations(data)
                        }
                        catch (err) {
                            console.error(`${errorName}, block [${key}]: ${err.stack}${err}`)
                            coreErrorCounts[key] = (coreErrorCounts[key] ?? 0) + 1
                        }
                    }

                    // Check end ms
                    endTime = new Date()

                    // Save ping
                    corePing[key] = endTime - startTime
                }
            }
        }, 1)
    }
    catch (error) {
        console.error(`${errorName}: CRITICAL - Cannot launch core: ${error}`)
    }
})
// =====================
// =====================
// =====================



// DP, которые мы уменьшаем вплоть до 0 (inclusive)
/** @type {Record<string, (p: Player) => void | undefined>} */
const dynamicPropertiesToDecrease = {
    'noRainFog': undefined,
    'noNightFog': undefined,
    'statsBonusByFiolix': undefined,
    'scrollOfHealingCD': (p) => new Chat.Message(p, fl(p, 'on_dp_reach_0.healing_scroll'), { type: 'thought' }).send(),
    'autoHPRegenCD': undefined,
    'speedBoostAfterKnockout': undefined,
    'speedBoost:level0': undefined,
    'speedBoost:level1': undefined,
    'speedBoost:level2': undefined,
    'speedBoost:level3': undefined,
    'shootingBoostBySpell_plus2': undefined,
    'shootingBoostBySpell_plus4': undefined,
    'shootingBoostBySpell_minus2': undefined,
    'shootingBoostBySpell_minus4': undefined,
    'allowArchilight': (p) => new Chat.Message(p, fl(p, 'on_dp_reach_0.archilight'), { type: 'thought' }).send(),
    'allowMagilight': (p) => new Chat.Message(p, fl(p, 'on_dp_reach_0.magilight'), { type: 'thought' }).send(),
    'foodCD': (p) => new Chat.Message(p, fl(p, 'food.can_gain_happiness_again'), { type: 'thought' }).send(),
    'spellOfSmallHead': (p) => new Chat.Message(p, fl(p, 'on_dp_reach_0.small_head'), { type: 'thought' }).send(),
    // Ultima Potions
    'maxMPBonusFromPotion': undefined,
    'maxMPBonusFromPotionImproved': undefined,

    'MPRegenBonusFromPotion': undefined,
    'MPRegenBonusFromPotionImproved': undefined,

    'freezingBlockByPotion': undefined,

    'weighLimitBonusByPotion': undefined,
    'weighLimitBonusByPotionImproved': undefined,

    'fiolix': undefined,

    'slowByCrippling': undefined,

    'explosiveWSkillCD': undefined,
    'invisibleWSkillCD': undefined,
    'killingMachineWSkill': undefined,
};

const movementComponentCache = new Cache()
const torchIds = ['minecraft:torch', 'minecraft:soul_torch', 'minecraft:copper_torch', 'minecraft:redstone_torch']

// Mana display
export function displayMPAndAdjacent(player) {

    // Определяем, как нам показать ману
    let manaStr = ''

    if (player.getDynamicProperty("myRule:manaDisplayMode") === 'integers') {
        manaStr = Math.floor(player.getDynamicProperty("mp"))
    }
    else {
        manaStr = player.getDynamicProperty("mp").toFixed(1)
    }

    // Определяем, что у нас за предмет
    const item = player.getComponent(EntityComponentTypes.Equippable).getEquipment(EquipmentSlot.Mainhand)

    // Объявляем переменную, где будем хранить число каналов посоха
    let staffChannelNum

    const itemTags = item?.getTags()

    // Мы держим посох
    if (itemTags?.includes('is_staff')) {

        for (const tag of itemTags) {
            if (tag.includes('staff_channels_')) {
                staffChannelNum = parseInt(tag.slice(15))
            }
        }

        if (staffChannelNum > 1 && !player.getDynamicProperty('hasEverHoldedMultiChannelStaff')) {
            sDP(player, 'hasEverHoldedMultiChannelStaff', true)
            msgFromGuide(player, fl(player, 'magic.thirst_multichannel_staff'))
        }

        const activeChannel = getActiveStaffChannel(player, staffChannelNum)
        const activeTarget = player.getDynamicProperty(`channel_${activeChannel}_target`)

        sendToActionBar(player, 'magicChannel', `§d${channelRomanNums[activeChannel - 1]} ` + fl(player, 'magic.channel'), 2)
        sendToActionBar(player, 'MP', `${manaStr} `, 2)
    }
    // Мы держим руну
    else if (itemTags?.includes('is_rune')) {

        // Определяем каналы
        const channels = 10

        const activeChannel = getActiveStaffChannel(player, channels, false)

        sendToActionBar(player, 'magicChannel', `§d${channelRomanNums[activeChannel - 1]} ` + fl(player, 'magic.channel'), 2)
        sendToActionBar(player, 'MP', `${manaStr} `, 2)
    }
    // Мы держим волшебную палочку
    else if (itemTags?.includes('is_wand')) {

        // Определяем каналы
        let channels
        for (const tag of itemTags) {
            if (tag.includes('wand_channels_')) {
                channels = parseInt(tag.slice(14))
            }
        }

        // Не удалось определить каналы
        if (channels === undefined) {
            console.warn(`Не удалось считать количество каналов на палочке. Игрок ${player}, предмет ${item.typeId}`)
            return undefined
        }

        const activeChannel = getActiveStaffChannel(player, channels, false)
        const currentChannel = `channel_${activeChannel}_target`
        const targetRuCurrent = player.getDynamicProperty(currentChannel) === 1 ? '§aна себя' : '§6на другого'
        const targetRuOpposite = player.getDynamicProperty(currentChannel) === 1 ? '§6на другого' : '§aна себя'

        sendToActionBar(player, 'magicChannel', `§d${channelRomanNums[activeChannel - 1]}§f канал ${targetRuCurrent}§f -> §o${targetRuOpposite}`, 2)
        sendToActionBar(player, 'MP', `${manaStr}`, 2)
    }
    // У нас амулет гиперсинергии
    else if (checkForItem(player, "Legs", 'arx:amul_hypersynergy') || checkForItem(player, "Legs", 'arx:amul_hypersynergy_improved') || checkForItem(player, "Legs", 'arx:amul_hypersynergy_superior')) {

        let channels = undefined

        if (checkForItem(player, "Legs", 'arx:amul_hypersynergy')) channels = 4
        else if (checkForItem(player, "Legs", 'arx:amul_hypersynergy_improved')) channels = 6
        else if (checkForItem(player, "Legs", 'arx:amul_hypersynergy_superior')) channels = 8

        const activeChannel = getActiveStaffChannel(player, channels, false)

        sendToActionBar(player, 'magicChannel', `§7${channelRomanNums[activeChannel - 1]} канал`, 2)
        sendToActionBar(player, 'MP', `${manaStr}`, 2)
    }

    // Выводим ману в любом случае
    sendToActionBar(player, 'MP', `${manaStr}`, 2)
}