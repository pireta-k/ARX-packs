import { Player, system, world, ItemStack, EquipmentSlot } from "@minecraft/server";
import { fl, sl } from "./lang/fetchLocalization";
import { sDP, iDP, DPManager } from "./arxLib/dp";
import { registerPlayerVars } from "./registerPlayerVars";
import { XP } from "./skills"
import { random } from "./arxLib/random";
import { ActionFormData } from "@minecraft/server-ui";

export class Knockout {

    /**
     * Knockout a player. The root enter-knockout function that manages all minor logic
     * @param {Player} p 
     */
    static async enter(p) {
        system.run(() => {
            console.log(p.RPName + ' has entered knockout')

            p.dimension.playSound('game.player.hurt', p.location)

            // Check
            if (!p?.isValid || !(p instanceof Player) || ['Creative', 'Spectator'].includes(p.getGameMode())) {
                return
            }

            // Reset fortitude anti-AFK
            sDP(p, 'fortitudeFade', 0)

            if (p.level > 7) {
                p.resetLevel()
                p.addLevels(7)
            }

            // Input Permissions
            this.applyInputPermissionOnEnter(p)

            // Report to player
            if (p.getDynamicProperty('hasEverBeenKnocked') !== true) {
                sDP(p, 'hasEverBeenKnocked', true)
            }

            // Set HP
            p.getComponent('minecraft:health').setCurrentValue(2)

            sDP(p, 'blockingResistanceCD', 0)

            // Set slot blockers
            this.setBlockersInAllEmptySlots(p)

            // Lock already-occupied slots so the victim cannot move, drop, or swap items
            // while knocked out. The robber can still steal them (rob.js strips the lock).
            this.lockOccupiedSlots(p)

            // Чистим данные о маги-фонарях
            sDP(p, 'allowMagilight', 0)
            sDP(p, 'allowArchilight', 0)

            // Передаём сущности данные о нокауте
            p.triggerEvent('arx:enter_knockout')

            // Очищаем прогресс навыков
            const difficulty = world.getDifficulty()
            if (['Hard', 'Normal'].includes(difficulty)) {
                XP.wipeSkillsProgress(p)
            }

            // Выставляем вариант анимации нокаута
            p.setProperty('arx:is_knocked_anim_var', random.int(0, 1))

            // Сбрасываем камеру
            p.runCommand('camera @s clear')

            // Count a knockout
            iDP(p, 'statistics:knockouts')

            // Стрессуем
            iDP(p, 'stress', 4000)

            // Выставляем откат нокаута
            sDP(p, 'respawnDelay', 40 - XP.getLevel(p, 'fortitude') * 2)
        })
    }

    static applyInputPermissionOnEnter(p) {
        p.inputPermissions.setPermissionCategory(1, false)
        p.inputPermissions.setPermissionCategory(2, false)
    }

    static applyInputPermissionOnExit(p) {
        p.inputPermissions.setPermissionCategory(1, false)
        p.inputPermissions.setPermissionCategory(2, false)
    }

    /**
     * Exit knockout
     * @param {Player} p 
     */
    static async exit(p) {
        // Unlock all slots (clears blockers + releases locks on occupied items)
        this.unlockSlots(p)
    }

    /**
     * Die completely and irretrievably
     * @param {Player} p 
     */
    static async RPDeath(p) {
        console.warn('RPDeath applies on: ' + p.RPName)

        p.runCommand('effect @s clear')
        p.triggerEvent('arx:exit_knockout')

        this.applyInputPermissionOnExit(p)

        p.setProperty('arx:bust_size', 0)
        system.run(() => {
            p.runCommand('function knockout_system/data_wipe/_wipe_main')
            p.runCommand('clear @s')
        })
        p.teleport({ x: -9999.5, y: 4, z: -9999.5 }, { dimension: world.getDimension('minecraft:overworld') })

        // Сносим переменные DP
        DPManager.clearOnRPDeath(p)
        registerPlayerVars(p)

        sDP(p, 'verify', true)
    }

    /**
     * Automatically detects all empty slots in a player's inventory 
     * and fills them with a locked 'arx:slot_blocker' item.
     * @param {import("@minecraft/server").Player} player
     */
    static setBlockersInAllEmptySlots(player) {
        const invComp = player.getComponent("minecraft:inventory");
        if (!invComp?.container) return;

        const container = invComp.container;

        // Loop through all slots in the main inventory
        for (let i = 0; i < container.size; i++) {
            const currentItem = container.getItem(i);

            // If the slot is empty, generate and force a locked blocker item into it
            if (currentItem === undefined) {
                try {
                    container.setItem(i, this.getBlockerItem());
                } catch (error) {
                    console.error(`Failed to set item lock in slot ${i}: ${error.message}`);
                }
            }
        }
    }

    static getBlockerItem() {
        const item = new ItemStack("arx:slot_blocker", 1)
        item.lockMode = "slot"
        return item
    }

    /**
     * Locks every occupied slot the player owns (main inventory + equipment)
     * so the victim cannot move, drop, or swap items while knocked out.
     * The lock is NOT a theft-deterrent — rob.js unlocks any stolen copy
     * before handing it to the robber.
     * Empty inventory slots are already filled with locked blocker items by
     * setBlockersInAllEmptySlots, so this method only locks real items.
     * @param {import("@minecraft/server").Player} player
     */
    static lockOccupiedSlots(player) {
        this._setSlotLockMode(player, "slot", true);
    }

    /**
     * Clears the slot blockers and unlocks every item the player owns
     * (main inventory + equipment), restoring normal (stealable) state
     * after the knockout.
     * @param {import("@minecraft/server").Player} player
     */
    static unlockSlots(player) {
        this._setSlotLockMode(player, null, false);
    }

    /**
     * Applies a lock mode to every owned slot (main inventory + equipment).
     * When locking, blocker items and empty slots are skipped. When unlocking,
     * blocker items are removed and all other items have their lock released.
     * @param {import("@minecraft/server").Player} player
     * @param {string|null} mode - "slot" to lock, null to unlock
     * @param {boolean} isLocking - true to lock, false to unlock
     */
    static _setSlotLockMode(player, mode, isLocking) {
        const slots = [
            EquipmentSlot.Head,
            EquipmentSlot.Chest,
            EquipmentSlot.Legs,
            EquipmentSlot.Feet,
            EquipmentSlot.Offhand
        ];

        // 1. Equipment (armor + offhand)
        const equipComp = player.getComponent("minecraft:equippable");
        if (equipComp) {
            for (const slot of slots) {
                let item;
                try { item = equipComp.getEquipment(slot); } catch (e) { item = undefined; }
                if (item === undefined) continue;

                if (isLocking) {
                    if (item.typeId === "arx:slot_blocker") continue;
                    try {
                        item.lockMode = mode;
                        equipComp.setEquipment(slot, item);
                    } catch (error) {
                        console.error(`Failed to lock equipment slot ${slot}: ${error.message}`);
                    }
                }
                else {
                    try {
                        if (item.typeId === "arx:slot_blocker") equipComp.setEquipment(slot, undefined);
                        else if (item.lockMode) { item.lockMode = "none"; equipComp.setEquipment(slot, item); }
                    } catch (error) {
                        console.error(`Failed to unlock equipment slot ${slot}: ${error.message}`);
                    }
                }
            }
        }

        // 2. Main inventory (includes the hotbar)
        const invComp = player.getComponent("minecraft:inventory");
        if (!invComp?.container) return;

        const container = invComp.container;
        for (let i = 0; i < container.size; i++) {
            const currentItem = container.getItem(i);
            if (currentItem === undefined) continue;

            if (isLocking) {
                // Skip blocker items (already locked) and only lock real items
                if (currentItem.typeId === "arx:slot_blocker") continue;
                try {
                    currentItem.lockMode = mode;
                    container.setItem(i, currentItem);
                } catch (error) {
                    console.error(`Failed to lock item in slot ${i}: ${error.message}`);
                }
            }
            else {
                try {
                    // Remove blocker items; release the lock on real items
                    if (currentItem.typeId === "arx:slot_blocker") container.setItem(i, undefined);
                    else if (currentItem.lockMode) { currentItem.lockMode = "none"; container.setItem(i, currentItem); }
                } catch (error) {
                    console.error(`Failed to unlock item in slot ${i}: ${error.message}`);
                }
            }
        }
    }

    /**
     * Kill your current character forever
     * @param {Player} p 
     */
    static suicide(p) {
        const suicideTitle = '§c' + fl(p, 'suicide.title')

        const form = new ActionFormData()
            .title(suicideTitle)
            .body(fl(p, 'suicide.body', [p.RPName]))
            .button(fl(p, 'suicide.confirm'))
            .button(fl(p, 'suicide.deny'))
            .show(p).then((r2) => {
                if (r2.selection === 0) {
                    const formConfirm = new ActionFormData()
                        .title(suicideTitle)
                        .body(fl(p, 'suicide.thinkTwice.body'))
                        .button("§c" + fl(p, 'suicide.thinkTwice.confirm', [p.RPName]))
                        .button(fl(p, 'suicide.thinkTwice.deny'))
                        .show(p).then((r2) => {
                            if (r2.selection === 0) {
                                this.RPDeath(p)
                            }
                        })
                }
            })
    }
}