// ARX javascript

// Imports - Minecraft
import { system, world, EntityComponentTypes, EquipmentSlot, Player, ItemStack, MolangVariableMap, CommandPermissionLevel, CustomCommandParamType, CustomCommandStatus, TicksPerSecond, EntityHealthComponent, Dimension, BlockComponentTypes, BlockTypes, Entity, EntityDamageCause, InputButton, ButtonState } from "@minecraft/server"

import './vanillaPrototypes'

// Imports - Arx functions 

import { XP } from './skills'
import { onConsume } from './food/onConsume'
import { registerCharacter } from "./registerCharacter"
import { showDialog } from './dialogues'
import { isEntityInCube } from './core/music_core'
import { Weight } from "./items/weight"
import { fl, sl } from './lang/fetchLocalization'

// Imports - Local scripts
import './chat'
import './core/core'
import './items/on_use_general'
import './magic/on_use_magic_items'
import './stabilityTesting'
import './camera/processCamera'
import './update/_update'
import './arxLib/weather'
import './items/books'

import { registerPlayerVars } from "./registerPlayerVars"
import { checkForItem } from "./items/checkForItem"
import { gDP, iDP, sDP } from "./arxLib/dp"
import { checkForTrait } from "./traits/traitsOperations"
import { getItem } from "./items/getItem"
import { WeaponSkillsSystem } from "./items/weaponSkills"
import { getActiveStaffChannel } from "./magic/getActiveStaffChannel"
import { getAdmins } from './arxLib/admin'
import { isPlayerCompletelyLoaded } from "./isPlayerCompletelyLoaded"
import { SB } from "./sb/structureBuilder"
import { emote, emotionsList } from './emote'
import { Rob } from "./rob"
import { Knockout } from "./knockout"
import { UI } from "./arxLib/UI"
import { infoScreen } from "./info/_infoScreen"
import { sleep } from "./arxLib/time"
import { vector, space } from "./arxLib/3d"
import { random } from "./arxLib/random"
import { bannedItems } from "./items/banned"
import { Cache } from "./arxLib/cache"
import { sPerm } from "./arxLib/shortcuts"
import { RLE, BWT, str2obj } from "./arxLib/converters"
import { ACSS } from "./sb/acss"
import { CustomForm, ObservableString } from "@minecraft/server-ui"
import { acssStorage } from "./sb/acssStorage"
import { NPCManager } from "./npcManager"
import { arxSettings } from "./info/arxSettings"
import { EffectStacker } from "./effectStacker"
import { infoAboutStats } from "./info/infoAboutStats"
import { sendToActionBar } from "./core/actionBarCore"
import { launchBlocking } from "./items/on_use_general"

/** 
 * Requires 3 numbers, like [1, 5, 53]
 * @typedef { number[] } ArxVersion 
 */

/**
 * Arx release data
 * @property { 'alpha' | 'beta' | 'special' | 'stable' } type - release type
 * @property {ArxVersion} version - Arx version
 * @property {string} repository - link to github
 * @property {string} uuid - uuid of Arx BP
 */
export const RELEASE = {
    type: "alpha",
    version: [0, 3, 4],
    repository: 'https://github.com/pireta-k/ARX-packs',
    uuid: '54d940a1-9f7c-42a9-9f41-e591764a8b60'
}

// Version check
/**
 * Checks, is the provided variable looks like an Arx version
 * @param {ArxVersion} version
 * @returns {boolean}
 */
export function isArxVersionValid(version) {
    if (!Array.isArray(version)) return false
    if (version.length !== 3) return false
    if (!version.every(v => typeof v === 'number')) return false
    return true
}

// Check provided Arx version (it's quite important because update system checks this version to detect updates)
if (!isArxVersionValid(RELEASE.version)) console.warn(`Arx version, provided in _main.js, doesn't look valid`)

world.afterEvents.playerButtonInput.subscribe((event) => {
    const button = event.button
    const state = event.newButtonState
    const player = event.player

    if (button === InputButton.Sneak) {
        if (state === ButtonState.Pressed) {
            const item = getItem(player, 'mainhand')
            if (item) {
                // Update staff display data
                const itemTags = item.getTags()
                let staffChannels
                for (const tag of itemTags) {
                    if (tag.includes('staff_channels_')) {
                        staffChannels = +tag.slice(15)
                    }
                }
                if (itemTags.includes('is_staff')) getActiveStaffChannel(player, staffChannels, true, true)
            }
        }
    }
})

const inventoryContainerCache = new Cache()
// Item change
world.afterEvents.playerInventoryItemChange.subscribe((event) => {
    const p = event.player
    const item = event.itemStack
    if (item) {
        const container = inventoryContainerCache.get(p, () => p.getComponent('minecraft:inventory')?.container)
        if (item.typeId in bannedItems) {

            container.setItem(event.slot, undefined)
            const bannedItemData = bannedItems[item.typeId]
            sl(p, 'item.bannedWasReplaced', [item.typeId])
            for (const ingredient in bannedItemData) {
                container.addItem(new ItemStack(ingredient, bannedItemData[ingredient]))
            }

            return // Exit
        }

        WeaponSkillsSystem.api.thirstProcessing(item, p, event.slot)
    }
    // Recount player's weight on the end of a current tick.
    // Prevents multiple recounts on the same tick
    if (!p.recountWeightOnNextTick) {
        system.run(() => {
            Weight.recount(p)
            p.recountWeightOnNextTick = false
        })
    }
    p.recountWeightOnNextTick = true
})

// A player spawned
world.afterEvents.playerSpawn.subscribe(async (event) => {
    const player = event.player
    player.nameTag = player.RPName ?? ''

    // Restart music
    sDP(player, 'musicLocation', undefined)

    sDP(player, 'camera:activeCamera', false)
    sDP(player, 'camera:tickCountdownToNextTimecode', 0)
    sDP(player, 'camera:numOfProcessedTimecodes', 0)

    registerPlayerVars(player)

    // If a player was knocked. 
    // InputPermissions resets after a player rejoins a world
    if (player.gDP('respawnDelay') !== 0) {
        Knockout.applyInputPermissionOnEnter(player)
    }

    // Is this the thirst time a player entered Arx?
    if (!gDP(player, 'hasEverPlayedArx')) {
        // Check GM
        if (player.getGameMode() === 'Creative') {
            player.setGameMode("Survival")
            if (world.getPlayers().length > 1) { // Notify moderator about player's gamemode changing 
                for (const admin of getAdmins()) {
                    sl(admin, 'lobby.new_player_auto_gamemode_change', [player.name], '§e')
                }
            }
        }


        sDP(player, 'hasEverPlayedArx', true)
    }
});

// Спавн сущностей
world.afterEvents.entitySpawn.subscribe((spawnEvent) => {
    const entity = spawnEvent.entity

    if (entity.typeId === 'arx:grass_generator_launcher') {
        for (let i = 0; i < (Math.random() * 20 + 5); i++) {
            generateGrass({ x: entity.location.x + Math.random() * 42 - 21, y: entity.location.y + Math.random() * 4 - 2, z: entity.location.z + Math.random() * 42 - 21 }, entity.dimension)
        }
        entity.remove()
    }

    else if (entity.typeId === 'arx:wandering_flame_of_mines') sDP(entity, 'dynamicLightPower', 9)
    else if (entity.typeId === 'arx:wandering_flame_of_night') sDP(entity, 'dynamicLightPower', 12)
})

/**
 * Creates grass realistically
 * @param {import("@minecraft/server").Vector3} vector3 
 * @param {Dimension} dimension 
 */
export function generateGrass(vector3, dimension) {
    if (dimension.id !== 'minecraft:overworld') return
    if (!dimension.isChunkLoaded(vector3)) return

    const currentBlock = dimension.getBlock(vector3)
    if (currentBlock?.typeId !== 'minecraft:air') return
    const blockBelow = currentBlock.below()
    // Если не трава, ничего не делаем
    if (blockBelow?.typeId !== 'minecraft:grass_block') return

    // Определяем, что ставить
    const grassRand = Math.random()
    let blockIdToPaste
    if (grassRand < 0.1) blockIdToPaste = 'minecraft:tall_grass'
    else if (grassRand < 0.15) blockIdToPaste = 'arx:stones'
    else if (grassRand < 0.18) blockIdToPaste = 'arx:kavra'
    else blockIdToPaste = 'minecraft:short_grass'

    currentBlock.setType(blockIdToPaste)
}

// Intercept damage
world.beforeEvents.entityHurt.subscribe((event) => {
    // === Vars ===
    let dmg = event.damage
    const e = event.hurtEntity
    const damager = event.damageSource.damagingEntity
    const cause = event.damageSource.cause
    let damagerItem

    // === Edit damage ===
    if (damager?.typeId === 'minecraft:player') {

        dmg += EffectStacker.get('basicStrength').count(damager)

        damagerItem = getItem(damager, 'mainhand')
        if (damagerItem) {

            // Adrenaline wskill
            if (WeaponSkillsSystem.api.hasSkill(damagerItem, 'adrenaline')) {
                const adrenalineArgs = WeaponSkillsSystem.api.getArgValues(damagerItem, 'adrenaline')
                if (damager.wellness < adrenalineArgs.healthThresholdPercent / 100) dmg *= ((100 + adrenalineArgs.damageBonusPercent) / 100)
            }

            // RatSlayer wskill
            if (WeaponSkillsSystem.api.hasSkill(damagerItem, 'ratSlayer')) {
                if (e.getComponent(EntityComponentTypes.TypeFamily)?.hasTypeFamily('rat')) {
                    dmg *= ((100 + WeaponSkillsSystem.api.getArgValues(damagerItem, 'ratSlayer').damageVSRatsBuffPercent) / 100)
                }
            }

            // maniacWeapon wskill
            if (WeaponSkillsSystem.api.hasSkill(damagerItem, 'maniacWeapon')) {
                if (e.typeId === 'minecraft:player' || ['villager', 'illager', 'wandering_trader', 'witch'].some(f => e.getComponent(EntityComponentTypes.TypeFamily)?.hasTypeFamily(f))) {
                    dmg *= ((100 + WeaponSkillsSystem.api.getArgValues(damagerItem, 'maniacWeapon').damageVSHumansBuffPercent) / 100)
                }
            }

            // Bloody wskill
            if (WeaponSkillsSystem.api.hasSkill(damagerItem, 'bloody')) {
                dmg *= ((100 + WeaponSkillsSystem.api.getArgValues(damagerItem, 'bloody').damageBuffPercent) / 100)
            }

            // Guardless wskill
            if (WeaponSkillsSystem.api.hasSkill(damagerItem, 'guardless')) {
                dmg *= ((100 + WeaponSkillsSystem.api.getArgValues(damagerItem, 'guardless').outcomingDamageBonusPercent) / 100)
            }

            // Mass wskill
            if (WeaponSkillsSystem.api.hasSkill(damagerItem, 'mass')) {
                if (gDP(damager, 'overLoading') > 0) dmg *= ((100 + WeaponSkillsSystem.api.getArgValues(damagerItem, 'mass').damageBonusPercent) / 100)
            }

            // Crippling wskill
            if (WeaponSkillsSystem.api.hasSkill(damagerItem, 'crippling')) {
                sDP(e, 'slowByCrippling', WeaponSkillsSystem.api.getArgValues(damagerItem, 'crippling').slowSec)
            }

            // Poisoned wskill
            if (WeaponSkillsSystem.api.hasSkill(damagerItem, 'poisoned')) {
                if (random.percent(WeaponSkillsSystem.api.getArgValues(damagerItem, 'poisoned').chancePercent)) system.run(() => e.addEffect('poison', 6 * TicksPerSecond))
            }

            // Domination wskill
            if (WeaponSkillsSystem.api.hasSkill(damagerItem, 'domination')) {
                const args = WeaponSkillsSystem.api.getArgValues(damagerItem, 'domination')
                const victimHPPercent = e.wellness * 100

                if (victimHPPercent < args.victimHPPercentThreshold) {
                    dmg *= ((100 + args.damageBonusPercent) / 100)
                }
            }

            // Soul stealer wskill
            if (WeaponSkillsSystem.api.hasSkill(damagerItem, 'soulStealer')) {
                if (e.getComponent(EntityComponentTypes.TypeFamily)?.hasTypeFamily('mob')) {
                    system.run(() => {
                        damager.addEffect('regeneration', WeaponSkillsSystem.api.getArgValues(damagerItem, 'soulStealer').regenSec * TicksPerSecond)
                    })
                }
            }

            // Armor piercer wskill
            if (WeaponSkillsSystem.api.hasSkill(damagerItem, 'armorPiercer')) {
                const args = WeaponSkillsSystem.api.getArgValues(damagerItem, 'armorPiercer')
                const ignoresArmorPercent = args.ignoresArmorPercent / 100
                const pierceDmg = dmg * ignoresArmorPercent
                dmg *= (1 - ignoresArmorPercent)
                system.run(() => {
                    e.applyDamage(pierceDmg, { cause: EntityDamageCause.override })
                })
            }

            // killingMachine wskill effect
            if (WeaponSkillsSystem.api.hasSkill(damagerItem, 'killingMachine')) {
                if (gDP(damager, 'killingMachineWSkill') > 0) dmg *= ((100 + WeaponSkillsSystem.api.getArgValues(damagerItem, 'killingMachine').damageBoostPercent) / 100)
            }
        }
    }

    if (e.typeId === 'minecraft:player') {

        const victimItem = getItem(e, 'mainhand')

        // Guardless wskill
        if (WeaponSkillsSystem.api.hasSkill(victimItem, 'guardless')) {
            dmg *= ((100 + WeaponSkillsSystem.api.getArgValues(victimItem, 'guardless').incomingDamageBonusPercent) / 100)
        }

        // Ugly wskill
        if (WeaponSkillsSystem.api.hasSkill(damagerItem, 'ugly')) {
            iDP(e, 'stress', WeaponSkillsSystem.api.getArgValues(damagerItem, 'ugly').stress)
        }

        // Painful
        if (WeaponSkillsSystem.api.hasSkill(damagerItem, 'painful')) {
            system.run(() => {
                e.addEffect('blindness', WeaponSkillsSystem.api.getArgValues(damagerItem, 'painful').blindSec * TicksPerSecond)
            })
        }
    }

    // AoE wskill (must be the last one)
    if (WeaponSkillsSystem.api.hasSkill(damagerItem, 'aoe')) {
        const args = WeaponSkillsSystem.api.getArgValues(damagerItem, 'aoe')
        system.run(() => {
            const entitiesToDamage = e.dimension.getEntities(
                {
                    location: e.location,
                    maxDistance: args.radius
                }
            ).filter(entityF => entityF !== e && entityF !== damager)

            entitiesToDamage.forEach(entityFE => {
                const dir = damager.getViewDirection()
                entityFE.applyDamage(dmg * (args.damagePercent / 100), { cause: cause })
            })
        })
    }

    // getComponent('minecraft:health')?.currentValue returns hp AFTER the entity has taken damage despite the fact that this is BEFORE event (wtf mojang?)
    /** @type {EntityHealthComponent} */
    const healthComponent = e.getComponent(EntityComponentTypes.Health)
    const healthBefore = (healthComponent?.currentValue ?? 0) + event.damage
    const healthAfter = healthBefore - dmg
    const fatal = healthComponent ? healthAfter <= 0 : false

    // === Custom logic ===

    // A player was damaged
    if (e.typeId === 'minecraft:player') {
        // Not registered. Decline damage
        if (!e.gDP('hasRegisteredCharacter')) {
            event.cancel = true
        }
        // Fatal. Enter knockout without vanilla death — unless the player holds a totem of undying
        // (mainhand or offhand), in which case let the lethal damage through so the engine
        // revives them (vanilla totem-on-death behavior). Knockout must not swallow it.
        else if (fatal) {
            const mainHandItem = getItem(e, 'mainhand')
            const offHandItem = getItem(e, 'offhand')
            const hasTotem = (mainHandItem?.typeId ?? '') === 'minecraft:totem_of_undying' || (offHandItem?.typeId ?? '') === 'minecraft:totem_of_undying'
            if (!hasTotem) {
                event.cancel = true
                Knockout.enter(e)
            }
            // Totem effect
            else {
                system.runTimeout(() => {
                    if (gDP(e, 'stress') > 0) sDP(e, 'stress', 0)
                }, 1)
            }
        }
    }

    if (fatal && damagerItem) {

        // orbSpawner
        if (damagerItem && WeaponSkillsSystem.api.hasSkill(damagerItem, 'orbSpawner')) {
            system.run(() => {
                for (let i = 0; i < WeaponSkillsSystem.api.getArgValues(damagerItem, 'orbSpawner').numOfOrbsCreated; i++) e.dimension.spawnEntity('minecraft:xp_orb', e.location)
            })
        }

        // Carnivore
        if (WeaponSkillsSystem.api.hasSkill(damagerItem, 'carnivore')) {
            if (e.getComponent(EntityComponentTypes.TypeFamily)?.hasTypeFamily('mob')) {
                system.run(async () => {
                    new Promise(async (resolve) => {
                        for (let i = 0; i < 3; i++) {
                            damager?.dimension?.playSound('random.eat', damager.location)
                            await sleep(4)
                        }

                        resolve()
                    })
                    damager.addEffect('saturation', WeaponSkillsSystem.api.getArgValues(damagerItem, 'carnivore').effectSec * TicksPerSecond, { showParticles: false })
                    sendToActionBar(damager, 'wSkillCarnivore', '§eYUMMY!', 40)
                })
            }
        }

        // Killing machine 
        if (WeaponSkillsSystem.api.hasSkill(damagerItem, 'killingMachine')) {
            const args = WeaponSkillsSystem.api.getArgValues(damagerItem, 'killingMachine')
            sDP(damager, 'attackCD', 0)
            sDP(damager, 'doNotTouchAttackCDThisTime', true)
            sDP(damager, 'killingMachineWSkill', args.timeSec)
        }
    }

    if (dmg <= 0) event.cancel = true

    // An attack dealed damage
    // This is sorta attack afterevent
    else {
        if (damagerItem) {
            if (!gDP(damager, 'explosiveWSkillCD') && WeaponSkillsSystem.api.hasSkill(damagerItem, 'explosive')) {
                system.run(async () => {
                    const args = WeaponSkillsSystem.api.getArgValues(damagerItem, 'explosive')
                    sDP(damager, 'explosiveWSkillCD', args.cd)
                    e.dimension.createExplosion(e.location, args.explosionRangeM, { breaksBlocks: false, causesFire: false })
                    await sleep(10)
                    e.applyDamage(5, { cause: EntityDamageCause.entityExplosion })
                })
            }

            if (!gDP(damager, 'invisibleWSkillCD') && WeaponSkillsSystem.api.hasSkill(damagerItem, 'invisible')) {
                system.run(async () => {
                    const args = WeaponSkillsSystem.api.getArgValues(damagerItem, 'invisible')
                    sDP(damager, 'invisibleWSkillCD', args.cdSec)
                    damager.addEffect('invisibility', args.invisibleSec * TicksPerSecond)
                    damager.dimension.playSound('mob.evocation_illager.cast_spell', damager.location)
                })
            }
        }
    }

    event.damage = dmg

    // console.warn(
    //     '\nhealthBefore: ', healthBefore,
    //     '\nhealthAfter: ', healthAfter,
    //     '\ndmg: ', dmg,
    //     '\nfatal: ', fatal
    // )
})

// Удары сущностей
world.afterEvents.entityHitEntity.subscribe((hitEvent) => {
    const damaged = hitEvent.hitEntity
    const damager = hitEvent.damagingEntity

    // Ударил игрок
    if (damager.typeId == 'minecraft:player') {
        iDP(damager, 'anticheat:autoclick_tracker')
        // Мечом модератора
        if (checkForItem(damager, "Mainhand", "arx:mod_sword")) {
            if (damager.hasTag('is_sneaking')) {
                damaged.remove()
            } else {
                damaged.kill()
            }
        }

        // Lobby character creation
        if (damaged.typeId === 'arx:lobby_character_creation') {
            const playerDeviceType = damager.clientSystemInfo.platformType
            switch (playerDeviceType) {
                case 'Desktop':
                    damager.sendMessage(`Right-click to interact`)
                    break
                case 'Mobile':
                    damager.sendMessage(`Long-press to interact`)
                    break
            }
        }
    }
    // Ударил культист воин
    if (damager.typeId == 'arx:cultist_warrior_rat') {
        if (Math.random() > 0.5) damager.runCommand('playanimation @s animation.cultist_warrior_rat.attack_slash')
        else damager.runCommand('playanimation @s animation.cultist_warrior_rat.attack_pierce')
    }
    // По игроку
    if (damaged.typeId === 'minecraft:player') {

        // Blocking
        if (gDP(damaged, 'blockingResistanceCD', 0) > 0) {

            // === CHECK: ATTACK FROM BEHIND? ===
            // Vector from blocker to attacker, projected to the XZ plane (Y is ignored)
            const toDamagerXZ = {
                x: damager.location.x - damaged.location.x,
                z: damager.location.z - damaged.location.z
            }
            // Blocker's view direction (already normalized), projected to the XZ plane
            const viewDirXZ = { x: damaged.getViewDirection().x, z: damaged.getViewDirection().z }

            // Dot product in the XZ plane: dot <= 0 means the attacker is behind or exactly sideways (90°+)
            // A stricter threshold (e.g. dot < -0.1 for "definitely behind") can be added later
            if (vector.dot(toDamagerXZ, viewDirXZ) <= 0) {
                if (damager.getDynamicProperty('basicStrength') > 0) {
                    const damagerItem = getItem(damager, 'mainhand')
                    const minimalDamage = damagerItem?.getTags()?.includes('is_weapon') ? 5 : 2

                    damaged.runCommand('camera @s fade time 0 0 1.5 color 200 20 10')
                    // Дамагаем с игнором брони
                    const damageAmount = Math.max(damager.getDynamicProperty('basicStrength') ?? 0, minimalDamage)
                    damaged.applyDamage(damageAmount, { cause: "ramAttack", damagingEntity: damager })
                    damaged.addEffect('slowness', 20, { amplifier: 1, showParticles: false })
                    sDP(damaged, 'blockingResistanceCD', 1)
                    // Backstab on a blocking player penalises the blocker's weapon cd; cap it so repeated
                    // from-behind hits cannot run the cooldown away (runaway "кд разгоняется" bug)
                    sDP(damaged, 'attackCD', Math.min(gDP(damaged, 'attackCD', 0) + 50, 100))
                }
                else {
                    if (damager.typeId === 'minecraft:player') damager.sendMessage('§cВы слишком ослаблены, чтобы нанести удар в спину')
                }
            }
            // Игроку попали в лицо
            else {

                const damagerItem = damager.typeId === 'minecraft:player' ? damager.getComponent(EntityComponentTypes.Equippable).getEquipment(EquipmentSlot.Mainhand) : undefined
                const damagedItem = damaged.getComponent(EntityComponentTypes.Equippable).getEquipment(EquipmentSlot.Mainhand)

                // Bypass blocking with WSkill slasher
                if (
                    gDP(damaged, 'blockingResistanceCD') > 0
                    && WeaponSkillsSystem.api.hasSkill(damagerItem, 'slasher')
                    && random.percent(WeaponSkillsSystem.api.getArgValues(damagerItem, 'slasher').chanceToIgnoreBlocking)
                ) {
                    console.warn(1)
                    system.run(async () => {
                        damaged.triggerEvent('arx:set_default_damage_sensor')
                        await (sleep(1))
                        damaged.dimension.playSound('item.break', damaged.location)
                        damaged.applyDamage(EffectStacker.get('basicStrength').count(damager) * WeaponSkillsSystem.api.getArgValues(damagerItem, 'slasher').dmgMult, { cause: EntityDamageCause.entityAttack, damagingEntity: damager })
                        damaged.triggerEvent('arx:set_blocking_damage_sensor')
                    })
                    return
                }

                // Animate attack + give CD. Default processAttack trigger won't trigger cus it triggers only when entity deals damage.
                if (damager.typeId === 'minecraft:player') processAttack(damager, false)

                const damagerItemTags = damagerItem?.getTags()
                const damagedItemTags = damagedItem?.getTags()

                // Звук
                const pitch = 0.7 + Math.random() * 0.6;
                if (damagerItem) {
                    if (damagerItemTags.includes('material_wooden')) damager.runCommand(`playsound blocking.onattack.wooden @a ~ ~ ~ 1 ${pitch}`)
                    else if (damagerItemTags.includes('material_stone')) damager.runCommand(`playsound blocking.onattack.stone @a ~ ~ ~ 1 ${pitch}`)
                    else if (damagerItemTags.includes('material_metal')) damager.runCommand(`playsound blocking.onattack.metal @a ~ ~ ~ 1 ${pitch}`)
                    else if (damagerItemTags.includes('material_rare_metal')) damager.runCommand(`playsound blocking.onattack.rare_metal @a ~ ~ ~ 1 ${pitch}`)
                }
                if (damagedItem) {
                    if (damagedItemTags.includes('material_wooden')) damaged.runCommand(`playsound blocking.onblock.wooden @a ~ ~ ~ 1 ${pitch}`)
                    else if (damagedItemTags.includes('material_stone')) damaged.runCommand(`playsound blocking.onblock.stone @a ~ ~ ~ 1 ${pitch}`)
                    else if (damagedItemTags.includes('material_metal')) damaged.runCommand(`playsound blocking.onblock.metal @a ~ ~ ~ 1 ${pitch}`)
                    else if (damagedItemTags.includes('material_rare_metal')) damaged.runCommand(`playsound blocking.onblock.rare_metal @a ~ ~ ~ 1 ${pitch}`)
                }

                damaged.runCommand('playsound on_block @a ~ ~ ~')
                damaged.runCommand('execute positioned ~ ~1.0 ~ positioned ^ ^ ^0.5 run particle arx:blocking_sparks')

                // Knockback
                // Damager
                const viewDirection = damager.getViewDirection()
                let pillarWSkillMult = 1
                if (WeaponSkillsSystem.api.hasSkill(damagerItem, 'pillar')) {
                    const pillarWSkillEffect = WeaponSkillsSystem.api.getArgValues(damagerItem, 'pillar').knockbackFromBlockingReductionPercent
                    pillarWSkillMult = Math.max(0, 1 - pillarWSkillEffect / 100)
                }
                damager.applyKnockback(
                    {
                        x: -viewDirection.x * pillarWSkillMult,
                        z: -viewDirection.z * pillarWSkillMult
                    },
                    0.2 * pillarWSkillMult
                )

                // Damaged
                const damagedBlockingSkill = Math.cbrt(XP.getLevel(damaged, 'blocking') + 1)
                damaged.applyKnockback(
                    {
                        x: viewDirection.x * 2 / damagedBlockingSkill,
                        z: viewDirection.z * 2 / damagedBlockingSkill
                    },
                    0.4 / damagedBlockingSkill
                )

                // Parry
                if (WeaponSkillsSystem.api.getSkillLevel(damagedItem, 'parry') > 0)
                    if (gDP(damaged, 'blockingResistanceCD') > 20) {
                        const deleteAttackCDTicks = WeaponSkillsSystem.api.getArgValues(damagedItem, 'parry').cdReductionSec * 20

                        const currCD = gDP(damaged, 'attackCD')

                        sDP(damaged, 'attackCD', Math.max(0, currCD - deleteAttackCDTicks))
                        sendToActionBar(damaged, 'parry', '§ePARRY', 5)
                        damaged.dimension.playSound('weapon.parry', damaged.location)
                    }

                sDP(damaged, 'blockingPlayerWasAttacked', 25) // Slow down blocking player a little

                XP.increaseSkillProgress(damaged, 'blocking', 20)
            }
        }
    }
})

// Постановка блоков
world.afterEvents.playerPlaceBlock.subscribe((placeEvent) => {
    iDP(placeEvent.player, 'statistics:blocks_placed')
})

// Ломание блоков
world.afterEvents.playerBreakBlock.subscribe((breakEvent) => {
    iDP(breakEvent.player, 'statistics:blocks_broken')
})

/**
 * Вычисляет расстояние между двумя сущностями
 * @param {Entity} entity1 - Первая сущность
 * @param {Entity} entity2 - Вторая сущность
 * @returns {number} Расстояние в блоках
 */
export function getDistanceBetween(entity1, entity2) {
    if (!entity1?.location || !entity2?.location) return undefined;

    return Math.hypot(
        entity1.location.x - entity2.location.x,
        entity1.location.y - entity2.location.y,
        entity1.location.z - entity2.location.z
    );
}

// Взаимодействие с сущностями на пкм
world.afterEvents.playerInteractWithEntity.subscribe(async (interactEvent) => {
    // Interaction with a plater
    if (interactEvent.target?.typeId == "minecraft:player") {

        const self = interactEvent.player // Initiator
        const target = interactEvent.target // The entity that was interacted with
        const distance = getDistanceBetween(target, self)

        if (distance < 2) {
            UI.dynamicActionFormData(self, {
                pickUp: {
                    exe: async () => {
                        if (!(await isPlayerCompletelyLoaded(target))) {
                            self.sendMessage(`${target.getDynamicProperty('name')} is not fully loaded yet...`)
                            return
                        }

                        if (getItem(target, 'mainhand')?.getTags().includes('is_weapon')) {
                            self.sendMessage("Can't pick up a player when he is holding a weapon")
                            return
                        }

                        if (getDistanceBetween(target, self) > 2) {
                            self.sendMessage("Can't reach a player")
                            return
                        }

                        target.runCommand(`ride @s start_riding "${self.name}" teleport_rider`)
                        target.runCommand('event entity @s arx:enter_knockout')
                        self.runCommand('playanimation @s animation.player.pick_up_knocked_player')
                    },
                    icon: "textures/ui/player_interaction/pick_up",
                },
                rob: {
                    condition: () => target.getProperty('arx:is_knocked'),
                    icon: "textures/ui/player_interaction/rob",
                    exe: () => Rob.openUI(self, target)
                },
                kill: {
                    condition: () => target.getProperty('arx:is_knocked') && !target.isRiding,
                    exe: () => Knockout.RPDeath(target),
                    icon: "textures/ui/player_interaction/kill",
                }
            },
                "player_interaction",
                { title: target.RPName }
            )
        }
        else if (getItem(self, 'mainhand')?.getTags()?.includes('is_weapon')) launchBlocking(self)
    }
    // Создание персонажа в лобби
    else if (interactEvent.target?.typeId == "arx:lobby_character_creation") {
        registerCharacter(interactEvent.player)
    }
    // Статуя Синриады у Порочных Садов
    else if (interactEvent.target?.typeId == "arx:statue_of_sinriada") {
        sl(interactEvent.player, 'lobby.statue_of_sinriada')
    }
    // Аси
    else if (interactEvent.target?.typeId == "arx:asi") {
        showDialog(interactEvent.player, 'asi', 'start')
    }
    // Газ в баре
    else if (interactEvent.target?.typeId == "arx:gasgolder_in_bar") {
        showDialog(interactEvent.player, 'gasgolder_in_bar_ch1', 'start')
    }
})

export const customDimensionIds = [
    'arx:guide_realm'
]

/** A memory to use in eval-like commnands */
export const memory = {}

// При запуске мира
system.beforeEvents.startup.subscribe(initEvent => {
    initEvent.blockComponentRegistry.registerCustomComponent('arx:blockInteration', {
        onPlayerInteract(event) { // Взаимодействие с блоком через ПКМ
            const p = event.player
            const b = event.block
            let executeOnBlockPosition = `execute positioned ${b.location.x} ${b.location.y} ${b.location.z} run `
            switch (b.type.id) {

                case "arx:iron_trap":
                    b.setType('arx:iron_trap_collapsed')
                    b.dimension.playSound('armor.equip_iron', b.location)
                    break
                case "arx:iron_trap_collapsed":
                    b.setType('arx:iron_trap')
                    b.dimension.playSound('armor.equip_iron', b.location)
                    break

                case "arx:vicious_demon_sword":
                    interactWithViciousDemonSpawner(event.player)
                    break

                // Мусорка
                case "arx:trash_can":
                    sl(event.player, 'trashCan', [], '§7§o')
                    event.player.sendMessage('\n')
                    break

                // Табличка у порочного демона
                case "arx:ancient_nameplate_in_scull_temple":
                    event.player.runCommand(executeOnBlockPosition + "function high_tec/nameplates/ancient_nameplate_in_scull_temple")
                    break

                // Cotton
                case "arx:cotton_plant":
                    if (b.permutation.getState("arx:growth_stage") == 6) { // Has the plant finally grown?
                        b.setPermutation(b.permutation.withState("arx:growth_stage", 4))
                        b.dimension.runCommand(executeOnBlockPosition + `loot spawn ~ ~ ~ loot "blocks/nature/cotton_plant_mature"`)
                    }
                    break

                // Grape
                case "arx:grape_plant":
                    const finalStage = 9

                    if (b.permutation.getState("arx:growth_stage") == finalStage) { // Has the plant finally grown?
                        b.setPermutation(b.permutation.withState("arx:growth_stage", 5))
                        b.dimension.runCommand(executeOnBlockPosition + `loot spawn ~ ~ ~ loot "blocks/nature/grape_mature_finally"`)
                    }
                    break

                // ACSS anchor
                case ACSS.anchorBlockTypeId:
                    if (!p) break

                    const dpComp = b.getComponent(BlockComponentTypes.DynamicProperties)
                    const oldBlockTypeId = gDP(b, 'replaceWith', 'minecraft:structure_void')

                    const blockToReplaceWithText = new ObservableString(oldBlockTypeId, { clientWritable: true })
                    blockToReplaceWithText.subscribe(callback => {
                        if (BlockTypes.get(callback)) dpComp.set('replaceWith', callback)
                    })

                    new CustomForm(p, "ACSS anchor")
                        .label('Block typeId to replace anchor with\n')
                        .textField('You can\'t enter a non-existent typeId', blockToReplaceWithText)
                        .show()
                    break

                // Guide's terminal
                case 'arx:guide_door_terminal':
                    if (!p) break

                    const isEnabled = b.permutation.getState('arx:enabled')
                    const statusText = isEnabled ? '1' : '0'

                    const guidesTerminalForm = new CustomForm(p, "Terminal")
                        .label('system> Ready')
                        .label('admin> Remote control active')
                        .label('admin> Local control disabled')
                        .label('')
                        .label('')
                        .label('Output: ' + statusText)
                        .show()
                    break
            }
        }
    });
    initEvent.blockComponentRegistry.registerCustomComponent('arx:onEntityStepOn', {
        onStepOn(event) { // Наступаение на блок
            const b = event.block
            const e = event.entity
            let executeOnBlockPosition = `execute positioned ${b.location.x} ${b.location.y} ${b.location.z} run `
            switch (b.type.id) {

                // Mushrooms
                case "arx:mushroom":
                case "arx:mp_mushroom":
                case "arx:fly_agaric":
                    if (e.typeId === "minecraft:player") {
                        b.setType('minecraft:air')
                    }
                    break

                // Iron trap
                case "arx:iron_trap":
                    if (e) {
                        b.setType('arx:iron_trap_collapsed')
                        e.addEffect('slowness', 5 * TicksPerSecond)
                        e.applyDamage(15, { cause: 'contact' })
                        b.dimension.playSound('random.anvil_land', b.location)

                        event.entity.runCommand(executeOnBlockPosition + "function blocks/iron_trap/iron_trap_collapse_by_step")
                    }
                    break
            }
        }
    });
    initEvent.blockComponentRegistry.registerCustomComponent('arx:onTick', {
        onTick(event) { // Тиканье блока
            const b = event.block
            const d = b.dimension
            let executeOnBlockPosition = `execute positioned ${b.location.x} ${b.location.y} ${b.location.z} run `
            switch (b.type.id) {

                // Защитные конструкции
                case "arx:wooden_obstruction":
                    d.runCommand(executeOnBlockPosition + "damage @e[type=!item, r=1] 1 none")
                    break
                case "arx:iron_obstruction":
                    d.runCommand(executeOnBlockPosition + "damage @e[type=!item, r=1] 4 none")
                    break
                case "arx:chloronite_obstruction":
                    d.runCommand(executeOnBlockPosition + "damage @e[type=!item, r=1] 8 none")
                    d.runCommand(executeOnBlockPosition + "effect @e[type=!item, r=1] fatal_poison 5 2")
                    break

                // Нагреватор
                case "arx:heater":
                    d.runCommand(executeOnBlockPosition + "tag @a[r=16] add heating_by_heater_block_activate")
                    d.runCommand(executeOnBlockPosition + "tag @a[r=16] add heating_by_heater_block_control")
                    break

                // Порочный кирпич
                case "arx:grim_stonebricks":
                    d.runCommand(executeOnBlockPosition + "particle arx:grim_stonebricks ~ ~ ~")
                    break

                // Горн
                case "arx:forge_crafting_table":
                    d.runCommand(executeOnBlockPosition + "particle minecraft:lava_particle ~ ~1 ~")
                    break

                default:
                    const blockId = event.block.typeId
                    // Baits
                    if (blockId.startsWith("arx:bait_")) {
                        event.block.setType('air')
                    }

                    // Блок - светящийся блок
                    if (blockId.startsWith("arx:dynamic_light_block")) {
                        // Получаем сущности рядом
                        const entities = event.block.dimension.getEntities({ location: event.block.location, maxDistance: 2 })
                        // Если никого нет, сразу ставим воздух
                        if (entities.length === 0) event.block.setType('minecraft:air')
                        // Если есть
                        else {
                            let allowBlockToStay = false
                            for (const entity of entities) {
                                const dynamicLightPower = entity.getDynamicProperty('dynamicLightPower')
                                const currentBlockLightPower = blockId.slice(24)
                                if (dynamicLightPower == currentBlockLightPower) allowBlockToStay = true
                            }
                            if (!allowBlockToStay) event.block.setType('minecraft:air')
                        }
                    }
            }
        }
    });
    initEvent.blockComponentRegistry.registerCustomComponent('arx:onRandomTick', {
        onRandomTick(event) { // Рандомное тиканье блока
            const b = event.block
            switch (b.type.id) {

                // Tea
                case "arx:tea_plant":
                    if (b.permutation.getState("arx:growth_stage") < 4 && Math.random() < 0.15) { // Has the plant finally grown?
                        b.setPermutation(b.permutation.withState("arx:growth_stage", b.permutation.getState("arx:growth_stage") + 1))
                    }
                    break

                // Cotton
                case "arx:cotton_plant":
                    if (b.permutation.getState("arx:growth_stage") < 6 && Math.random() < 0.07) { // Has the plant finally grown?
                        b.setPermutation(b.permutation.withState("arx:growth_stage", b.permutation.getState("arx:growth_stage") + 1))
                    }
                    break

                // Grape
                case "arx:grape_plant":
                    if (b.permutation.getState("arx:growth_stage") < 9 && Math.random() < 0.1) { // Has the plant finally grown?
                        b.setPermutation(b.permutation.withState("arx:growth_stage", b.permutation.getState("arx:growth_stage") + 1))
                    }
                    break
            }
        }
    })
    for (const dId of customDimensionIds) {
        initEvent.dimensionRegistry.registerCustomDimension(dId)
    }
    // === Custom commands ===
    const ccr = initEvent.customCommandRegistry

    // Weapon upgrade
    ccr.registerCommand(
        {
            name: 'arx:weapon',
            description: 'Inspect your weapon',
            permissionLevel: CommandPermissionLevel.Any,
            cheatsRequired: false,
        },
        origin => {
            const player = origin.initiator ?? origin.sourceEntity
            system.run(() => { WeaponSkillsSystem.api.showUI(player) })
            return { status: CustomCommandStatus.Success }
        }
    )
    ccr.registerEnum('arx:weaponSkill', Object.keys(WeaponSkillsSystem.skills))
    // Weapon cheat
    ccr.registerCommand(
        {
            name: 'arx:add-weapon-skill',
            description: 'Add a skill to your weapon',
            permissionLevel: CommandPermissionLevel.Admin,
            cheatsRequired: false,
            mandatoryParameters: [
                {
                    name: 'arx:weaponSkill',
                    type: CustomCommandParamType.Enum
                }
            ],
        },
        (origin, skillId) => {
            const player = origin.initiator ?? origin.sourceEntity
            system.run(() => {
                const item = getItem(player, 'mainhand')
                if (item) {
                    WeaponSkillsSystem.api.private.addSkill(skillId, item)
                    WeaponSkillsSystem.api.private.saveItemToMainhand(item, player)
                    player.sendMessage('Success')
                }
                else player.sendMessage('Fail')
            })
        }
    )
    // Structure Builder
    ccr.registerEnum('arx:sbOptions', ['p1', 'p2', 'fill', 'recursive-delete', 'clear-stuck-tickingareas'])
    ccr.registerCommand(
        {
            name: 'arx:sb',
            description: 'Structure Builder functions',
            permissionLevel: CommandPermissionLevel.GameDirectors,
            cheatsRequired: true,
            mandatoryParameters: [
                {
                    name: 'arx:sbOptions',
                    type: CustomCommandParamType.Enum
                }
            ],
            optionalParameters: [
                {
                    name: 'blockToFillWith',
                    type: CustomCommandParamType.BlockType
                }
            ]
        },
        (origin, arg0, arg1) => {
            const p = origin.initiator ?? origin.sourceEntity
            if (arg0 === "p1") {
                SB.api.point.set(p, 1, p.location)
            }
            else if (arg0 === "p2") {
                SB.api.point.set(p, 2, p.location)
            }
            else if (arg0 === 'fill') {
                system.run(() => { SB.api.fill(p.dimension, SB.api.point.get(p, 1), SB.api.point.get(p, 2), arg1 ?? 'minecraft:air').then(result => p.sendMessage(result)) })
            }
            else if (arg0 === 'recursive-delete') {
                system.run(() => { SB.api.recursiveDelete(p.dimension, SB.api.point.get(p, 1)).then(result => p.sendMessage(result)) })
            }
            else if (arg0 === 'clear-stuck-tickingareas') {
                system.run(() => {
                    let counter = 0
                    world.tickingAreaManager.getAllTickingAreas().forEach(ta => {
                        if (ta.identifier.startsWith('sb:')) {
                            world.tickingAreaManager.removeTickingArea(ta)
                            counter++
                        }
                    })
                    p.sendMessage('Removed ' + counter + ' SB tickingareas')
                })
            }
            return { status: CustomCommandStatus.Success }
        }
    )
    // Emote
    ccr.registerEnum('arx:emotionsEnum', emotionsList)
    ccr.registerCommand(
        {
            name: 'arx:emote',
            description: 'Run emotion',
            permissionLevel: CommandPermissionLevel.Any,
            cheatsRequired: false,
            mandatoryParameters: [
                {
                    name: 'arx:emotionsEnum',
                    type: CustomCommandParamType.Enum
                }
            ]
        },
        (origin, emotion) => {
            const p = origin.initiator ?? origin.sourceEntity
            // Run emotion
            if (!emotionsList.includes(emotion)) {
                return { status: CustomCommandStatus.Failure, message: fl(p, 'emote.invalid_emotion') }
            }
            emote(p, emotion)
            return { status: CustomCommandStatus.Success }
        }
    )
    // Ftp (Fast teleportation)
    ccr.registerEnum('arx:ftpOptions', ['spawn', 'lobby', 'save', 'load'])
    ccr.registerCommand(
        {
            name: 'arx:ftp',
            description: 'Fast teleportation (for specific Arx locations)',
            permissionLevel: CommandPermissionLevel.Admin,
            cheatsRequired: false,
            mandatoryParameters: [
                {
                    name: 'arx:ftpOptions',
                    type: CustomCommandParamType.Enum
                }
            ]
        },
        (origin, arg0) => {
            const p = origin.initiator ?? origin.sourceEntity
            // Action
            switch (arg0) {

                case 'spawn':
                    const spawn = world.gDP('worldSpawnPoint')
                    if (spawn) {
                        system.run(() => {
                            p.teleport(spawn, { dimension: world.getDimension('minecraft:overworld') })
                        })
                    } else {
                        p.sendMessage('§cCannot do it beacuse Arx spawn do not exist')
                    }

                    break

                case 'lobby':
                    system.run(() => {
                        p.teleport({ x: -9999.5, y: 4, z: -9999.5 }, { dimension: world.getDimension('minecraft:overworld') })
                    })
                    break

                case 'save':
                    p.sDP('ftpSaved', { location: p.location, dimensionId: p.dimension.id })
                    p.sendMessage('Location saved')
                    break

                case 'load':
                    const saved = p.gDP('ftpSaved')
                    if (saved) {
                        system.run(() => {
                            p.teleport(saved.location, { dimension: world.getDimension(saved.dimensionId) })
                        })
                    } else {
                        p.sendMessage('§cNo location saved')
                    }
                    break
            }
            return { status: CustomCommandStatus.Success }
        }
    )
    // SetName
    ccr.registerCommand(
        {
            name: 'arx:setname',
            description: 'Change in-game name',
            permissionLevel: CommandPermissionLevel.Any,
            cheatsRequired: false,
            mandatoryParameters: [
                {
                    name: 'arx:name',
                    type: CustomCommandParamType.String
                }
            ]
        },
        (origin, arg0) => {
            const player = origin.initiator ?? origin.sourceEntity
            if (!arg0) {
                sl(player, 'custom_commands.setName.cannot.empty')
                return
            }
            if (arg0.length > 30) {
                sl(player, 'custom_commands.setName.cannot.long')
                return
            }
            system.run(() => {
                player.sDP('name', arg0)
                player.nameTag = arg0
                sl(player, 'custom_commands.setName.success', [arg0])
            })
        }
    )
    // Menu
    ccr.registerCommand(
        {
            name: 'arx:menu',
            description: 'Open Arx menu',
            permissionLevel: CommandPermissionLevel.Any,
            cheatsRequired: false,
        },
        origin => {
            const player = origin.initiator ?? origin.sourceEntity
            system.run(() => infoScreen(player))
        }
    )
    // Menu short
    ccr.registerCommand(
        {
            name: 'arx:m',
            description: 'Open Arx menu',
            permissionLevel: CommandPermissionLevel.Any,
            cheatsRequired: false,
        },
        origin => {
            const player = origin.initiator ?? origin.sourceEntity
            system.run(() => infoScreen(player))
        }
    )

    // Settings
    ccr.registerCommand(
        {
            name: 'arx:settings',
            description: 'Open Arx settings',
            permissionLevel: CommandPermissionLevel.Any,
            cheatsRequired: false,
        },
        origin => {
            const player = origin.initiator ?? origin.sourceEntity
            system.run(() => arxSettings(player))
        }
    )

    // Stats
    ccr.registerCommand(
        {
            name: 'arx:stats',
            description: 'View your stats',
            permissionLevel: CommandPermissionLevel.Any,
            cheatsRequired: false,
        },
        origin => {
            const player = origin.initiator ?? origin.sourceEntity
            system.run(() => infoAboutStats(player))
        }
    )

    // Suicide
    ccr.registerCommand(
        {
            name: 'arx:suicide',
            description: 'Die forever',
            permissionLevel: CommandPermissionLevel.Any,
            cheatsRequired: false,
        },
        origin => {
            const player = origin.initiator ?? origin.sourceEntity
            system.run(() => Knockout.suicide(player))
        }
    )

    // Clear cache
    ccr.registerCommand(
        {
            name: 'arx:clear-cache',
            description: 'Clear Arx cache. Can possibly fix problems with Arx',
            permissionLevel: CommandPermissionLevel.Admin,
            cheatsRequired: false
        },
        origin => {
            const p = origin.initiator ?? origin.sourceEntity
            Cache.resetCaches()
            p.sendMessage('Cache cleared')
        }
    )

    // Check delay
    ccr.registerCommand(
        {
            name: 'arx:check-eval-delay',
            description: 'Run a JS code cnd check it\'s delay',
            permissionLevel: CommandPermissionLevel.Admin,
            cheatsRequired: true,
            mandatoryParameters: [
                {
                    name: 'arx:command',
                    type: CustomCommandParamType.String
                }
            ]
        },
        (origin, command) => {
            const me = origin.initiator ?? origin.sourceEntity
            if (!gDP(world, 'allowUnsafeCommands')) {
                me.sendMessage('§cUnsafe commands are disabled in your world')
                return
            }
            system.run(() => {
                try {
                    const start = new Date()
                    for (let i = 0; i < 10000; i++) {
                        eval(command)
                    }
                    const end = new Date()
                    const diff = end - start
                    me.sendMessage('§bPing x10000§f: ' + diff + 'ms')
                }
                catch (error) {
                    me.sendMessage('§cEval runtime error§f: ' + error)
                }
            })
        }
    )

    // Eval
    ccr.registerCommand(
        {
            name: 'arx:eval',
            description: 'Run a JS code',
            permissionLevel: CommandPermissionLevel.Admin,
            cheatsRequired: true,
            mandatoryParameters: [
                {
                    name: 'arx:command',
                    type: CustomCommandParamType.String
                }
            ]
        },
        (origin, command) => {
            const me = origin.initiator ?? origin.sourceEntity
            if (!gDP(world, 'allowUnsafeCommands')) {
                me.sendMessage('§cUnsafe commands are disabled in your world')
                return
            }

            const rayEntity = me.getEntitiesFromViewDirection()[0]?.entity
            const rayBlock = me.getBlockFromViewDirection({ 'includePassableBlocks': true })?.block

            system.run(() => {
                let result
                try {
                    result = eval(command)
                }
                catch (err) {
                    me.sendMessage('§cEval runtime error§f: ' + err)
                    return
                }

                if (typeof result === 'object') result = JSON.stringify(result)
                else if (typeof result === 'number' || result === undefined || isNaN(result)) result = String(result)
                me.sendMessage(String(result))
            })
        }
    )

    ccr.registerCommand(
        {
            name: 'arx:remove-system-tickingareas',
            description: 'Remove tickingareas, created by Arx',
            permissionLevel: CommandPermissionLevel.Admin,
            cheatsRequired: true
        },
        (origin) => {
            const me = origin.initiator ?? origin.sourceEntity
            if (!gDP(world, 'allowUnsafeCommands')) {
                me.sendMessage('§cUnsafe commands are disabled in your world')
                return
            }

            world.tickingAreaManager.removeAllTickingAreas()
        }
    )

    // Stress
    ccr.registerEnum('arx:stressOptions', ['min', 'null', 'max'])
    ccr.registerCommand(
        {
            name: 'arx:stress',
            description: 'Manage your stress',
            permissionLevel: CommandPermissionLevel.Admin,
            cheatsRequired: false,
            mandatoryParameters: [
                {
                    name: 'arx:stressOptions',
                    type: CustomCommandParamType.Enum
                }
            ],
            optionalParameters: [
                {
                    name: 'arx:target',
                    type: CustomCommandParamType.PlayerSelector
                }
            ]
        },
        (origin, option, targets) => {
            if (!(targets?.length > 0) && !origin.sourceEntity) return { status: CustomCommandStatus.Failure }
            /** @type {Player[] | undefined} */
            const players = targets?.length > 0 ? targets : [origin.sourceEntity]

            let value
            switch (option) {
                case 'min': value = -5000; break
                case 'null': value = 0; break
                case 'max': value = 5000; break
            }

            players.forEach((p => {
                sDP(p, 'stress', value)
                p.sendMessage(`Your stress was set to ${option}`)
            }))

            return { status: CustomCommandStatus.Success }
        }
    )
})

// Попадание сняряда по сущности
world.afterEvents.projectileHitEntity.subscribe((hitEvent) => {
    const damagedEntity = hitEvent.getEntityHit().entity
    const damager = hitEvent.source

    if (damager?.typeId === "minecraft:player" && hitEvent.projectile?.typeId === "minecraft:arrow") {

        if ((getEntityFamilies(damagedEntity).includes('mob') || getEntityFamilies(damagedEntity).includes('animal') || getEntityFamilies(damagedEntity).includes('monster') || damagedEntity.typeId === 'player') &&
            damager != damagedEntity) {

            XP.increaseSkillProgress(damager, "shooting", 15)
        }
    }
})

/**
 * @param {Entity} entity 
 * @param {Entity} damager 
 * @param {number} damage 
 * @param {EntityDamageCause} cause 
 */
function bleed(entity, damager, damage, cause) {
    // If dmg < threshold, do not bleed
    const bleedThreshold = 2
    if (damage < bleedThreshold) return

    // Check cause
    if (["campfire", "drowning", "magma", "soulCampfire", "starve", "suffocation", "fire", "fireTick", "freezing", "lava"].includes(cause)) return

    let intencity = damage - bleedThreshold

    if (damager?.typeId === "minecraft:player") {
        if (checkForItem(damager, "legs", "arx:amul_bloody_circle")) intencity *= 3
        const mainhandItem = getItem(damager, "mainhand")
        if (WeaponSkillsSystem.api.hasSkill(mainhandItem, "bloody")) intencity *= (1 + WeaponSkillsSystem.api.getArgValues(mainhandItem, "bloody").bloodPercent / 100)
    }

    if (intencity > 100) intencity = 100

    const particleLoc = entity.getHeadLocation()

    if (intencity > 0) {
        // One emitter per colour (4 total); per-drop count through MolangVariableMap (variable.count).
        // Particle JSON emitter_rate_instant num_particles = "Math.max(variable.count * 3.33, 3.33)" emits
        // max(count, ~1) drops in a 0.3 s burst (4 emitters total instead of ~800 spawnParticle calls).
        // Counts are ~2x less than the old loop-variant (user: blood was too much).
        const hitDirection = damager?.getViewDirection() ?? { x: 0, y: 0, z: 0 }
        const mkBloodMolang = (count) => {
            const m = new MolangVariableMap()
            m.setVector3("variable.direction", hitDirection)
            m.setFloat("variable.count", count)
            return m
        }
        entity.dimension.spawnParticle("arx:blood_drop_bright", particleLoc, mkBloodMolang(intencity * 2.5))
        entity.dimension.spawnParticle("arx:blood_drop_brightest", particleLoc, mkBloodMolang(intencity * 0.5))
        entity.dimension.spawnParticle("arx:blood_drop_dark", particleLoc, mkBloodMolang(intencity))
        if (intencity > 5) entity.dimension.spawnParticle("arx:blood_drop_darkest", particleLoc, mkBloodMolang(0.5))
    }
}



const bleedingMobIds = [
    // Vanilla mobs
    'minecraft:cow', 'minecraft:sheep', 'minecraft:chicken', 'minecraft:pig', 'minecraft:bat', 'minecraft:wolf', 'minecraft:polar_bear', 'minecraft:ocelot', 'minecraft:cat',
    'minecraft:parrot', 'minecraft:rabbit', 'minecraft:llama', 'minecraft:horse', 'minecraft:donkey', 'minecraft:mule', 'minecraft:turtle', 'minecraft:panda', 'minecraft:fox', 'minecraft:cave_spider',
    'minecraft:piglin', 'minecraft:hoglin', 'minecraft:goat', 'minecraft:axolotl', 'minecraft:frog', 'minecraft:camel', 'minecraft:sniffer', 'minecraft:armadillo',

    'minecraft:villager', 'minecraft:pillager',

    'minecraft:player',

    // Arx
    "arx:cave_rat", "arx:fat_larva", "arx:deer", "arx:tsugunder", "arx:snow_lady", "arx:snow_bars", "arx:small_rat_white", "arx:small_rat_black", "arx:rat_monster_white", "arx:rat_monster",
    "arx:rat_eliminator", "arx:leech", "arx:larva", "arx:kapibara", "arx:hungry_rat", "arx:goose", "arx:gasgolder_istribitor", "arx:gasgolder", "arx:gabz", "arx:frintser", "arx:fiercewolf", "arx:crocodile",
    "arx:buffalo", "arx:big_leech", "arx:bear", "arx:baguk"
]

// Damage causes that make the whipping dummy react (direct physical hits only;
// DoT / environmental damage such as poison or wither is intentionally ignored)
const WHIPPING_DUMMY_HIT_CAUSES = ['entityAttack', 'projectile', 'blockExplosion', 'entityExplosion']

// Ранение сущности
world.afterEvents.entityHurt.subscribe((hurtEvent) => {
    const damager = hurtEvent.damageSource.damagingEntity
    const damaged = hurtEvent.hurtEntity
    const damageCause = hurtEvent.damageSource.cause

    // Bleed
    if (bleedingMobIds.includes(damaged.typeId)) {
        bleed(damaged, damager, hurtEvent.damage, damageCause)
    }

    // Если ранили игрока
    if (damaged.typeId === "minecraft:player" && hurtEvent.damage >= 0) {
        const player = damaged

        // Проверяем тип урона
        if (damaged.id !== damager?.id && ['campfire', 'contact', 'drowning', 'fall', 'magma', 'soulCampfire', 'starve', 'suffocation', 'fire', 'fireTick', 'freezing'].includes(damageCause)) {

            XP.increaseSkillProgress(damaged, "hp", hurtEvent.damage * 10)

            if (checkForItem(player, 'Legs', 'arx:amul_dash')) player.applyKnockback({ x: (Math.random() - 0.5) * 6, z: (Math.random() - 0.5) * 6 }, 0.3)
        }

        // Стресс
        {
            const stressMultiplier = checkForTrait(player, 'cowardly') ? 2 : 1

            const valueToAccure = hurtEvent.damage * 150 * stressMultiplier + 50

            if (valueToAccure > 0) iDP(player, 'stress', valueToAccure)
        }
        // Visual
        {
            player.runCommand('camerashake add @s 0.5 0.1 rotational')
            player.runCommand('camerashake add @s 0.2 0.1 positional')
            player.addEffect('blindness', 20, { amplifier: 0, showParticles: false })
        }
        // Обработка черты "добрый"
        const nearbyPlayers = space.getPlayersInRadius(player, 10, false)
        for (const nearbyPlayer of nearbyPlayers) {
            if (checkForTrait(nearbyPlayer, 'kind')) {
                if (hurtEvent.damage > 0) iDP(nearbyPlayer, 'stress', 30 * hurtEvent.damage)
            }
        }


        player.heartBeatFading = 0
    }
    else if (damaged.typeId === "arx:whipping_dummy") { // Если ранили куклу для битья
        damaged.dimension.getEntities({ type: 'minecraft:player', location: damaged.location, maxDistance: 8 }).forEach(p => p.sendMessage(`§cDMG >>> §l§f${hurtEvent.damage.toFixed(1)}`))
        const randomIndex = random.int(1, 4)
        damaged?.runCommand(`effect @s instant_health 1 255 true`)

        if (WHIPPING_DUMMY_HIT_CAUSES.includes(damageCause)) {
            damaged?.runCommand(`playanimation @s animation.whipping_dummy.on_hit${randomIndex}`)
            damaged?.runCommand(`playsound whipping_dummy.take_hit @a ~ ~ ~`)
            const particlesNum = hurtEvent.damage > 200 ? 200 : hurtEvent.damage
            for (let i = 0; i < particlesNum; i++) {
                damaged?.runCommand('particle arx:whipping_dummy_filing ~ ~ ~')
            }
        }
    }
    else if (damaged.typeId === "arx:gasgolder") {
        damaged.runCommand('summon arx:gasgolder_istribitor ~ ~ ~ facing @p')
        damaged.runCommand('effect @a[r=7] blindness 2 0 true')
        damaged.runCommand('playsound mob.rat_eliminator.spawn @a ~ ~ ~')

        damaged.runCommand('event entity @s arx:on_hurt_event')
    }

    // Если атакует игрок
    if (damager) { // Проверяем, есть ли вообще атакующая сущность
        // Если атакует игрок
        if (damager.typeId === "minecraft:player" && damageCause !== "projectile" && !damager.hasTag('used_magic_damage_just_now')) {

            processAttack(damager)

            // Вкач. Проверяем, не бьем ли мы куклу для битья
            if ((getEntityFamilies(damaged).includes('mob') || getEntityFamilies(damaged).includes('animal') || getEntityFamilies(damaged).includes('monster') || getEntityFamilies(damaged).includes('player'))
                && damaged != damager) {

                XP.increaseSkillProgress(damager, "strength", hurtEvent.damage * 2)
                WeaponSkillsSystem.api.increaseXP(damager, getItem(damager, 'mainhand'), hurtEvent.damage)
                if (gDP(damager, 'overLoading') > 0) XP.increaseSkillProgress(damager, "endurance", hurtEvent.damage * 4)
            }
        }
    }
})

/** Обрабатываем атаку. Выдаем кд + анимируем */
function processAttack(player, playSound = true) {
    const weapon = getItem(player, 'mainhand')

    let cdToAdd = 0

    if (weapon) { // Определяем, есть ли какие-то теги на том, чем наносим удар

        const tags = weapon.getTags()

        if (tags.includes("is_dagger")) {
            cdToAdd = 20
            if (playSound) player.runCommand('playsound knife_use @a ~ ~ ~')
            if (player.isOnGround) playRandomAnimation(player, ['animation.attack.dagger.a', 'animation.attack.dagger.b'])
            else playRandomAnimation(player, ['animation.attack.dagger.c'])
        }
        else if (tags.includes("is_default_sword")) {
            cdToAdd = 30
            if (playSound) player.runCommand('playsound knife_use @a ~ ~ ~')
            if (player.isMoving) playRandomAnimation(player, ['animation.attack.default.fast_moving'])
            else playRandomAnimation(player, ['animation.attack.default.a', 'animation.attack.default.b', 'animation.attack.default.c'])
        }
        else if (tags.includes("is_heavy_sword")) {
            cdToAdd = 60
            if (playSound) player.runCommand('playsound axe_use @a ~ ~ ~')
            playRandomAnimation(player, ['animation.attack.heavy.a'])
        }
        else if (tags.includes("is_lance")) {
            cdToAdd = 40
            if (playSound) player.runCommand('playsound knife_use @a ~ ~ ~')
            playRandomAnimation(player, ['animation.attack.lance.a', 'animation.attack.lance.b'])
        }
        else if (tags.includes("is_long_sword")) {
            cdToAdd = 40
            if (playSound) player.runCommand('playsound knife_use @a ~ ~ ~')
            playRandomAnimation(player, ['animation.attack.longsword.a', 'animation.attack.longsword.b', 'animation.attack.longsword.c'])
        }
        else if (tags.includes("is_scythe")) {
            cdToAdd = 40
            if (playSound) player.runCommand('playsound knife_use @a ~ ~ ~')
            playRandomAnimation(player, ['animation.attack.scythe.a'])
        }
        else if (tags.includes("is_staff")) {
            cdToAdd = 40
            if (playSound) player.runCommand('playsound knife_use @a ~ ~ ~')
            playRandomAnimation(player, ['animation.attack.staff.a'])
        }
        else if (tags.includes("is_hheavy_sword")) {
            cdToAdd = 80
            if (playSound) player.runCommand('playsound axe_use @a ~ ~ ~')
            playRandomAnimation(player, ['animation.attack.veryheavy.a'])
        }
        else if (tags.includes("is_wand")) {
            cdToAdd = 30
            playRandomAnimation(player, ['animation.attack.unarmed.a'])
        }
        else { // Например, игрок атакует куриным мясом. Оно не регистрируется, как оружие
            cdToAdd = 35
            playRandomAnimation(player, ['animation.attack.unarmed.a'])
        }
    }
    else { // Атакующий атакует руками
        cdToAdd = 35
        playRandomAnimation(player, ['animation.attack.unarmed.a'])
    }

    // Decrease by wskill
    if (WeaponSkillsSystem.api.hasSkill(weapon, 'synergy')) {
        cdToAdd *= (1 - WeaponSkillsSystem.api.getArgValues(weapon, 'synergy').reduceAttackCDPercent / 100)
    }

    if (gDP(player, 'doNotTouchAttackCDThisTime')) {
        sDP(player, 'doNotTouchAttackCDThisTime', false)
        return
    }
    iDP(player, 'attackCD', cdToAdd)
}

/**
 * Проигрывает случайную анимацию у игрока
 * @param {Player} player - игрок, у которого будет проиграна анимация
 * @param {string[]} animations - массив названий анимаций (строки)
 */
function playRandomAnimation(player, animations) {
    if (!animations || animations.length === 0) {
        console.warn("playRandomAnimation: передан пустой массив анимаций");
        return;
    }

    const randomAnimation = animations[Math.floor(Math.random() * animations.length)];
    player.runCommand(`playanimation @s ${randomAnimation}`);
}

// Функция для получения family сущности
export function getEntityFamilies(entity) {
    const familyComponent = entity.getComponent(EntityComponentTypes.TypeFamily);

    if (familyComponent) {
        // Компонент 'minecraft:family' существует.
        return familyComponent.getTypeFamilies(); // Возвращаем массив строк.
    } else {
        return []; // Возвращаем пустой массив.
    }
}

// Food catch
world.afterEvents.itemCompleteUse.subscribe((event) => {
    onConsume(event.source, event.itemStack)
})

// Entity dies
world.afterEvents.entityDie.subscribe(async event => {
    const e = event.deadEntity

    // Count mob kills (only mobs/monsters killed by a player)
    const killer = event.damageSource?.damagingEntity
    if (killer instanceof Player) {
        const families = getEntityFamilies(e)
        if (families.includes('mob') || families.includes('monster')) {
            iDP(killer, 'statistics:mobs_killed')
        }
    }

    if (e.typeId === 'arx:rat_ghost') {

        const locationToFartParticles = vector.upLift(e.location)
        const locationToFartParticlesHigh = vector.upLift(locationToFartParticles)
        const initialLocation = e.location
        const d = e.dimension

        d.spawnParticle('arx:rat_eliminator_spawn_outward', locationToFartParticles)
        // TO-DO Play scary sound
        // Spawn red fog
        {
            const molang = new MolangVariableMap()
            molang.setColorRGB('color', { red: 0.95, green: 0.1, blue: 0.1 })
            molang.setFloat('lifetime', 7)
            molang.setFloat('intensity', 30)
            molang.setFloat('range', 4)
            d.spawnParticle('arx:3d_fog__material_add', locationToFartParticles, molang)
        }
        await sleep(40)
        d.spawnParticle('arx:rat_eliminator_spawn_inward', locationToFartParticles)

        await sleep(90)
        d.playSound('the_scarlet_hunger.summon', locationToFartParticles)
        d.spawnParticle('arx:rat_eliminator_gate', locationToFartParticlesHigh)
        await sleep(10)
        // TO-DO Play stunning sound
        // Spawn red fog
        {
            const molang = new MolangVariableMap()
            molang.setColorRGB('color', { red: 0.95, green: 0.1, blue: 0.1 })
            molang.setFloat('lifetime', 0.5)
            molang.setFloat('intensity', 120)
            molang.setFloat('range', 1.5)
            d.spawnParticle('arx:3d_fog__material_add', locationToFartParticles, molang)
        }
        d.spawnEntity('arx:rat_eliminator', initialLocation)
        d.spawnParticle('arx:rat_eliminator_spawn_end', locationToFartParticlesHigh)
    }
})

world.beforeEvents.playerPlaceBlock.subscribe(event => {
    const p = event.player

    if (p.getProperty('arx:is_knocked')) event.cancel = true
})