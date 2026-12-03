// Imports - Minecraft
import { world, system, TicksPerSecond, ItemStack, EntityComponent, EntityComponentTypes, EquipmentSlot, EntitySwingSource } from "@minecraft/server";
import { ActionFormData, CustomForm, ModalFormData, ObservableBoolean, ObservableNumber, ObservableString } from "@minecraft/server-ui";

import { setScore } from "../arxLib/scoresOperations";
import { getNearestPlayer } from "../getNearestPlayer"
import { checkForItem } from "./checkForItem"
import { infoScreen } from '../info/_infoScreen'
import { manageCD } from "../manageCD";
import { clearTraits, acquireTrait } from '../traits/traitsOperations'
import { iDP, sDP, gDP } from "../arxLib/dp";
import { sl } from "../lang/fetchLocalization";
import { onUseSBHammer, SB } from "../sb/structureBuilder";
import { consumeFiolix } from "../food/fiolix";
import { random } from "../arxLib/random";
import { getItem } from "./getItem";
import { str2obj, obj2str, md5 } from "../arxLib/converters";
import { NPCManager } from "../npcManager";
import { sPerm } from "../arxLib/shortcuts";
import { vector } from "../arxLib/3d";
import { Weight } from "./weight";

// RMB
world.afterEvents.itemUse.subscribe(async (event) => {
    const player = event.source
    /** @type {ItemStack} */
    const item = getItem(player, 'mainhand')
    switch (event.itemStack.typeId) {

        // Test
        case "arx:mod_sword":
            if (manageCD(player)) {

            }
            break

        // StructureBuilder Hammer
        case "arx:structurebuilder_hammer":
            onUseSBHammer(player)
            break

        // JS console
        case 'arx:js_console':
            const oldJS = String(gDP(item, 'js') || '')
            const codeToEval = new ObservableString(oldJS, { clientWritable: true })
            codeToEval.subscribe(callback => {
                sDP(item, 'js', callback)
            })

            const oldRepeats = +gDP(item, 'repeats', 1)
            const repeats = new ObservableString(String(oldRepeats), { clientWritable: true })
            repeats.subscribe(callback => {
                const number = parseInt(callback.trim())
                if (number < 1) console.error('Cannot set a non-number times of repeat')
                else sDP(item, 'repeats', callback)
            })

            const oldCheckDelay = gDP(item, 'checkDelay', false)
            const checkDelayToggle = new ObservableBoolean(oldCheckDelay, { clientWritable: true })
            checkDelayToggle.subscribe(callback => {
                sDP(item, 'checkDelay', callback)
            })

            const oldReportSuccess = gDP(item, 'reportSuccess', true)
            const reportSuccessToggle = new ObservableBoolean(oldReportSuccess, { clientWritable: true })
            reportSuccessToggle.subscribe(callback => {
                sDP(item, 'reportSuccess', callback)
            })

            new CustomForm(player, new ObservableString('JS console settings'))
                .textField('Eval', codeToEval)
                .textField('Repeat, times', repeats)
                .toggle('Check delay', checkDelayToggle)
                .toggle('Send result in chat', reportSuccessToggle)
                .show().then(r => {
                    // Overwrite an item
                    let code = String(gDP(item, 'js'))
                    if (code.length > 30) code = code.slice(0, 30) + '...'
                    if (code) item.setLore([code])
                    player.getComponent(EntityComponentTypes.Equippable)?.setEquipment(EquipmentSlot.Mainhand, item)
                })

            break

        // Cigarettes
        case "arx:cigarette_kavra":
            if (manageCD(player)) {
                player.runCommand("execute at @s facing ^ ^ ^0.5 positioned ^ ^ ^0.5 run particle arx:cigarette_smoke ~ ~1.6 ~")
                player.runCommand("playanimation @s animation.player.smoke")
                player.runCommand("clear @s arx:cigarette_fiolix 0 1")
                player.addEffect('regeneration', 8 * TicksPerSecond)
            }
            break
        case "arx:cigarette_fiolix":
            if (manageCD(player)) {
                player.runCommand("execute at @s facing ^ ^ ^0.5 positioned ^ ^ ^0.5 run particle arx:cigarette_smoke ~ ~1.6 ~")
                player.runCommand("playanimation @s animation.player.smoke")
                player.runCommand("clear @s arx:cigarette_fiolix 0 1")
                consumeFiolix(player, random.int(50, 70))
            }
            break

        // BOOKS
        // Book cases
        case 'arx:book_case_a':
            player.runCommand('clear @s arx:book_case_a')
            player.runCommand('loot give @s loot "custom/book_case_a"')
            break
        case 'arx:book_case_b':
            player.runCommand('clear @s arx:book_case_b')
            player.runCommand('loot give @s loot "custom/book_case_b"')
            break
        case 'arx:book_case_c':
            player.runCommand('clear @s arx:book_case_c')
            player.runCommand('loot give @s loot "custom/book_case_c"')
            break
        case 'arx:book_case_d':
            player.runCommand('clear @s arx:book_case_d')
            player.runCommand('loot give @s loot "custom/book_case_d"')
            break

        case 'book_about_ancients':
            break
        case 'book_about_march':
            break
        case 'book_about_tsaskhin':
            break
        case 'book_asarocchi_i':
            break
        case 'book_asarocchi_ii':
            break
        case 'book_asarocchi_iii':
            break
        case 'book_asarocchi_iv':
            break
        case 'book_asarocchi_ix':
            break
        case 'book_asarocchi_v':
            break
        case 'book_asarocchi_vi':
            break
        case 'book_asarocchi_vii':
            break
        case 'book_asarocchi_viii':
            break
        case 'book_asarocchi_x':
            break
        case 'book_dext':
            break
        case 'book_dragon_artifacts':
            break
        case 'book_golfari':
            break
        case 'book_holy_sakura':
            break
        case 'book_legend_of_fallen_god':
            break
        case 'book_mage_notes':
            break
        case 'book_nameless_paladin':
            break
        case 'book_of_immortal_eagle':
            break
        case 'book_philosophy':
            break
        case 'book_thinking_about_gods':
            break
        case 'book_wandering_puppet':
            break

        // Особые 
        case "arx:big_storybook":
            if (manageCD(player)) {
                const rand = Math.random()

                if (rand < 0.333) {
                    player.sendMessage('Вы прочитали §dполезную§f историю.')
                    player.runCommand('xp 100 @s')
                    for (let i = 0; i < 4; i++) {
                        player.runCommand('summon minecraft:xp_orb')
                    }
                }

                else if (rand < 0.5) {
                    player.sendMessage(' Вы прочитали §aинтересную§f историю!')
                    iDP(player, 'stress', -1000)
                }
                else if (rand < 0.666) {
                    player.sendMessage(' Вы прочитали §cгрустную§f историю.')
                    iDP(player, 'stress', 1500)
                }

                else if (rand < 0.8) {
                    player.sendMessage('Вы прочитали §cстрашную§f историю!')
                    acquireTrait(player, [0, 0, 1])
                }
                else if (rand < 0.932) {
                    player.sendMessage('Вы прочитали §bпоучительную§f историю.')
                    acquireTrait(player, [0, 1, 0])
                }
                else {
                    player.sendMessage('Вы прочитали §eвоодушевляющую§f историю!')
                    acquireTrait(player, [1, 0, 0])
                }


                player.runCommand('playsound item.book.page_turn @a ~ ~ ~')
                if (Math.random() < 0.15) {
                    player.sendMessage('Истории в книжке закончились')
                    player.runCommand('clear @s arx:big_storybook 0 1')
                    player.runCommand('playsound random.break @a ~ ~ ~')
                }
            }
            break

        case "arx:bunker_access_card":
            if (manageCD(player)) {
                if (!world.getDynamicProperty('isRatBarOpened')) {
                    sDP(world, 'isRatBarOpened', true)
                    system.runTimeout(() => {
                        player.dimension.playSound('beep.long', { x: -2098, y: 63, z: 1497 })
                    }, 20)
                    system.runTimeout(() => {
                        player.dimension.playSound('beep.long', { x: -2098, y: 63, z: 1497 })
                    }, 60)
                    system.runTimeout(() => {
                        player.dimension.playSound('beep.long', { x: -2098, y: 63, z: 1497 })
                    }, 90)
                    system.runTimeout(() => {
                        player.dimension.playSound('abrupt_closing_of_metal_door', { x: -2098, y: 63, z: 1497 })
                        player.runCommand('fill -2100 61 1498 -2100 63 1497 air')
                        player.runCommand('execute positioned -2098 63 1497 run camerashake add @a[r=10]')
                    }, 220)
                }
            }
            break

        case "arx:scientific_book":
            if (manageCD(player)) {
                player.runCommand("function books/scientific_book")
            }
            break
        case "arx:scientific_book_unused":
            if (manageCD(player)) {
                player.runCommand("function books/scientific_book_unused")
            }
            break

        // Полотенце
        case "arx:towel":
            if (manageCD(player, false)) {
                if (!player.isMoving) {
                    if (!player.isInWater) {
                        manageCD(player)
                        const currentWet = player.getDynamicProperty('wetness')
                        const valueWet = checkForItem(player, 'chest', undefined) ? 1200 : 300
                        sDP(player, 'wetness', currentWet - valueWet)
                        player.runCommand('playsound armor.equip_leather @a ~ ~ ~ ')
                        player.addEffect('slowness', 30, { amplifier: 1, showParticles: false })
                    } else {
                        player.sendMessage('§cВылезьте из воды, чтобы вытереться')
                    }
                } else {
                    player.sendMessage('§cВстаньте на месте, чтобы вытереться')
                }
            }
            break

        case "arx:big_xp_book":
            player.runCommand("function books/big_xp_book")
            break
        case "arx:mid_xp_book":
            player.runCommand("function books/mid_xp_book")
            break
        case "arx:small_xp_book":
            player.runCommand("function books/small_xp_book")
            break

        case "arx:xp_shard":
            player.runCommand('xp 30')
            player.runCommand('summon xp_orb')
            player.runCommand('summon xp_orb')
            player.runCommand('summon xp_orb')
            player.runCommand('clear @s arx:xp_shard 0 1')
            break

        case "arx:xp_megashard":
            player.runCommand('xp 270')
            player.runCommand('summon xp_orb')
            player.runCommand('summon xp_orb')
            player.runCommand('summon xp_orb')
            player.runCommand('summon xp_orb')
            player.runCommand('summon xp_orb')
            player.runCommand('summon xp_orb')
            player.runCommand('summon xp_orb')
            player.runCommand('summon xp_orb')
            player.runCommand('summon xp_orb')
            player.runCommand('clear @s arx:xp_megashard 0 1')
            break

        case "arx:pouch_with_dyes":
            const dyeVar = Math.floor(Math.random() * 19) + 1
            player.runCommand(`playsound bundle.insert @a ~ ~ ~`)
            player.runCommand(`clear @s arx:pouch_with_dyes 0 1`)
            player.runCommand(`give @s dye 1 ${dyeVar}`)
            break

        case "arx:bundle_with_vinyl":
            const vinylVar = Math.floor(Math.random() * 14)
            player.runCommand(`clear @s arx:bundle_with_vinyl 0 1`)
            switch (vinylVar) {
                case 0: player.runCommand('give @s minecraft:music_disc_11')
                    break
                case 1: player.runCommand('give @s minecraft:music_disc_13')
                    break
                case 2: player.runCommand('give @s minecraft:music_disc_5')
                    break
                case 3: player.runCommand('give @s minecraft:music_disc_blocks')
                    break
                case 4: player.runCommand('give @s minecraft:music_disc_cat')
                    break
                case 5: player.runCommand('give @s minecraft:music_disc_chirp')
                    break
                case 6: player.runCommand('give @s minecraft:music_disc_far')
                    break
                case 7: player.runCommand('give @s minecraft:music_disc_mall')
                    break
                case 8: player.runCommand('give @s minecraft:music_disc_mellohi')
                    break
                case 9: player.runCommand('give @s minecraft:music_disc_otherside')
                    break
                case 10: player.runCommand('give @s minecraft:music_disc_stal')
                    break
                case 11: player.runCommand('give @s minecraft:music_disc_strad')
                    break
                case 12: player.runCommand('give @s minecraft:music_disc_wait')
                    break
                case 13: player.runCommand('give @s minecraft:music_disc_ward')
                    break
            }
            break


        case "arx:myterious_eye":
            if (manageCD(player)) {
                const randTitle = Math.floor(Math.random() * 10)
                if (randTitle == 0) { player.runCommand(`tellraw @s { "rawtext": [ { "text": "§dМистическое око предсказывает вам хороший день для рыбалки" } ] }`) }
                if (randTitle == 1) { player.runCommand(`tellraw @s { "rawtext": [ { "text": "§dМистическое око предсказывает вам хороший день для приключений" } ] }`) }
                if (randTitle == 2) { player.runCommand(`tellraw @s { "rawtext": [ { "text": "§dМистическое око предсказывает вам плохой день" } ] }`) }
                if (randTitle == 3) { player.runCommand(`tellraw @s { "rawtext": [ { "text": "§dМистическое око предсказывает вам ужасный день. Лучшим решением будет остаться дома" } ] }`) }
                if (randTitle == 4) { player.runCommand(`tellraw @s { "rawtext": [ { "text": "§dМистическое око предсказывает вам хороший день для сделок" } ] }`) }

                if (randTitle == 5) { player.runCommand(`tellraw @s { "rawtext": [ { "text": "§dМистическое око предсказывает вам хороший день для сражений" } ] }`) }
                if (randTitle == 6) { player.runCommand(`tellraw @s { "rawtext": [ { "text": "§dМистическое око предсказывает вам хороший день для вызова вашей удаче" } ] }`) }
                if (randTitle == 7) { player.runCommand(`tellraw @s { "rawtext": [ { "text": "§dМистическое око предсказывает вам хороший день для похода в шахту" } ] }`) }
                if (randTitle == 8) { player.runCommand(`tellraw @s { "rawtext": [ { "text": "§dМистическое око предсказывает вам хороший день для путешествий" } ] }`) }
                if (randTitle == 9) { player.runCommand(`tellraw @s { "rawtext": [ { "text": "§dМистическое око предсказывает вам хороший день для пополнения своих коллекций. Займитесь созданием экипировки" } ] }`) }
            }
            break

        // Свитки
        case "arx:scroll_of_healing":
            if (player.getDynamicProperty('scrollOfHealingCD') == 0) {
                sDP(player, 'scrollOfHealingCD', 60)
                player.runCommand('effect @s regeneration 10 1 true')
                player.runCommand('clear @s arx:scroll_of_healing 0 1')
                player.runCommand(`tellraw @s { "rawtext": [ { "text": "§aСвиток использован!" } ] }`)
                player.runCommand('playsound elemental_use @a ~ ~ ~')
            }
            else {
                player.runCommand(`tellraw @s { "rawtext": [ { "text": "§cНевозможно использовать свиток регенерации чаще, чем раз в минуту!" } ] }`)
            }
            break

        case "arx:scroll_of_oblivion":
            setScore(player, 'stress', 0)
            player.runCommand('clear @s arx:scroll_of_oblivion 0 1')
            player.runCommand(`tellraw @s { "rawtext": [ { "text": "§aСвиток использован!" } ] }`)
            player.runCommand('playsound elemental_use @a ~ ~ ~')
            break

        case "arx:scroll_of_water_blocking":
            sDP(player, 'wetness', 0)
            setScore(player, 'water_block', 30)
            player.runCommand('clear @s arx:scroll_of_water_blocking 0 1')
            player.runCommand(`tellraw @s { "rawtext": [ { "text": "§aСвиток использован!" } ] }`)
            player.runCommand('playsound elemental_use @a ~ ~ ~')
            break

        case "arx:scroll_of_barrier_breaking":
            let cubeSize = 10;
            // Получаем координаты игрока
            let playerPos = player.location;

            // Вычисляем начальную точку куба (левый нижний ближний угол), 
            // чтобы центр куба совпадал с позицией игрока.
            let origin = {
                x: Math.floor(playerPos.x - cubeSize / 2),
                y: Math.floor(playerPos.y - cubeSize / 2),
                z: Math.floor(playerPos.z - cubeSize / 2)
            };

            // Получаем измерение
            const dimension = world.getDimension("minecraft:overworld");

            // Итерируемся по каждому блоку в кубе
            for (let x = 0; x < cubeSize; x++) {
                for (let y = 0; y < cubeSize; y++) {
                    for (let z = 0; z < cubeSize; z++) {
                        // Вычисляем абсолютные координаты блока
                        let blockX = origin.x + x;
                        let blockY = origin.y + y;
                        let blockZ = origin.z + z;

                        // Строим команду fill для замены конкретного блока, если он arx:magic_barrier
                        let fillCommand = `fill ${blockX} ${blockY} ${blockZ} ${blockX} ${blockY} ${blockZ} minecraft:air replace arx:magic_barrier`;

                        // Выполняем команду fill для этого блока
                        dimension.runCommand(fillCommand);
                    }
                }
            }

            player.runCommand('playsound elemental_use @a ~ ~ ~')

            // Убираем использованный свиток у игрока
            player.runCommand('clear @s arx:scroll_of_barrier_breaking 0 1');

            break;
        // Demon book
        case "arx:demon_book":
            if (manageCD(player)) {
                const r = Math.random()
                // DEFAULT RARITY
                // Demon damages
                if (r < 0.16) {
                    sl(player, 'book_demon.damage')
                    player.applyDamage(8, { cause: 'magic' })
                }
                // Demon grants regen
                else if (r < 0.32) {
                    sl(player, 'book_demon.regen')
                    player.addEffect('regeneration', 60, { amplifier: 1, showParticles: true })
                }
                // Demon grants coal
                else if (r < 0.48) {
                    sl(player, 'book_demon.grants_coal')
                    player.runCommand('give @s coal')
                }
                // Demon is busy
                else if (r < 0.64) {
                    sl(player, 'book_demon.busy')
                }
                // Demon grants power
                else if (r < 0.94) {
                    sl(player, 'book_demon.grants_power')
                    player.addEffect('strength', 400, { amplifier: 0, showParticles: false })
                }
                // Demon grants mask
                else if (r < 0.97) {
                    sl(player, 'book_demon.grants_mask')
                    player.runCommand('give @s arx:demon_mask')
                }
                // RARE
                // Demon left book
                else if (r < 0.98) {
                    sl(player, 'book_demon.leave_book')
                    player.runCommand('clear @s arx:demon_book')
                    player.runCommand('give @s book')
                }
                // Poisoning
                else if (r < 0.99) {
                    sl(player, 'book_demon.poison')
                    player.addEffect('poison', 2400, { amplifier: 0, showParticles: true })
                }
                // Levitation
                else {
                    sl(player, 'book_demon.levitate')
                    player.addEffect('levitation', 3, { amplifier: 40, showParticles: false })
                }
            }
            break

        // Info book
        case "arx:united_player_data":
            infoScreen(player)
            break

        // Хай-тек
        case "arx:universal_radio_key":
            player.runCommand("function high_tec/urk/router")
            break

        // Прочее
        case "arx:action_break_arm":
            if (manageCD(player)) {
                player.runCommand("function actions/beat_prisoner/action_break_arm")
            }
            break
        case "arx:action_break_leg":
            if (manageCD(player)) {
                player.runCommand("function actions/beat_prisoner/action_break_leg")
            }
            break
        case "arx:action_stab":
            if (manageCD(player)) {
                player.runCommand("function actions/beat_prisoner/action_stab")
            }
            break

        case "arx:wipe_traits":
            clearTraits(player, true)
            player.sendMessage('Все черты §aсброшены!')
            player.runCommand('clear @s arx:wipe_traits 0 1')
            player.runCommand('playsound elemental_use @a ~ ~ ~')
            break

        // Сравнение НЕ через ID предмета
        default:
            if (item?.getTags().includes("is_dagger")) {
                if (manageCD(player)) {
                    launchBlocking(player)
                    player.runCommand('playanimation @s animation.block.dagger.a')
                }
            }
            else if (item?.getTags().includes("is_default_sword")) {
                if (manageCD(player)) {
                    launchBlocking(player)
                    player.runCommand('playanimation @s animation.block.default.a')
                }
            }
            else if (item?.getTags().includes("is_heavy_sword")) {
                if (manageCD(player)) {
                    launchBlocking(player)
                    player.runCommand('playanimation @s animation.block.heavy.a')
                }
            }
            else if (item?.getTags().includes("is_lance")) {
                if (manageCD(player)) {
                    launchBlocking(player)
                    player.runCommand('playanimation @s animation.block.lance.a')
                }
            }
            else if (item?.getTags().includes("is_long_sword")) {
                if (manageCD(player)) {
                    launchBlocking(player)
                    player.runCommand('playanimation @s animation.block.longsword.a')
                }
            }
            else if (item?.getTags().includes("is_scythe")) {
                if (manageCD(player)) {
                    launchBlocking(player)
                    player.runCommand('playanimation @s animation.block.scythe.a')
                }
            }
            else if (item?.getTags().includes("is_hheavy_sword")) {
                if (manageCD(player)) {
                    launchBlocking(player)
                    player.runCommand('playanimation @s animation.block.veryheavy.a')
                }
            }
    }
})

// LMB
world.afterEvents.playerSwingStart.subscribe((event) => {
    const p = event.player
    const item = event.heldItemStack

    if (!item || event.swingSource === EntitySwingSource.DropItem) return

    switch (item.typeId) {
        case 'arx:structurebuilder_hammer':
            const b = p.getBlockFromViewDirection()?.block
            if (b) {
                try {
                    SB.api.point.set(p, 1, b.location)
                }
                catch { } // Block is too far away
            }
            break

        case 'arx:js_console':
            const command = gDP(item, 'js')
            const reportSuccess = gDP(item, 'reportSuccess', true)
            const checkDelay = gDP(item, 'checkDelay', false)
            const repeats = gDP(item, 'repeats', 1)
            if (command === undefined) {
                p.sendMessage('§cNo code to execute')
                break
            }

            // Vars
            const me = p
            const rayEntity = me.getEntitiesFromViewDirection()[0]?.entity
            const rayBlock = me.getBlockFromViewDirection({ 'includePassableBlocks': true })?.block

            let startDate
            let endDate
            let result

            if (checkDelay) startDate = new Date()

            try {
                if (repeats === 1) result = eval(command)
                else {
                    let thirtsPass = true
                    for (let i = 0; i < repeats; i++) {
                        const cycleResult = eval(command)
                        if (thirtsPass) {
                            result = cycleResult
                            thirtsPass = false
                        }
                    }
                }

                if (reportSuccess) {
                    p.sendMessage(String(result))
                }
            }
            catch (error) {
                p.sendMessage('§cEval runtime error§f: ' + error)
            }

            if (checkDelay) p.sendMessage('§bPing§f: ' + (new Date() - startDate) + 'ms')

            break
    }
})

function launchBlocking(player) {
    // Выдаем группу компонентов для блокировки
    player.runCommand('event entity @s arx:set_blocking_damage_sensor')
    sDP(player, 'blockingResistanceCD', 30)
    // Запрещаем урон
    sDP(player, 'prohibit_damage', 30)
}