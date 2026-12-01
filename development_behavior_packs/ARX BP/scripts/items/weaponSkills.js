import { system, EntityComponentTypes, EquipmentSlot, ItemStack, Player, Container } from "@minecraft/server"
import { ActionFormData, CustomForm, ObservableBoolean } from "@minecraft/server-ui"
import { gDP, sDP } from "../arxLib/dp"
import { getItem } from "./getItem"
import { fl, sl } from "../lang/fetchLocalization"
import { obj2str } from "../arxLib/converters"

/**
 * @typedef WeaponSkill
 * @prop {(data: WeaponSkillData) => void} [onPickSkill] - run instantly after a player picked this weapon
 * @prop {(data: WeaponSkillData) => void} [onAttack] - run when the sword bearer attacks
 * @prop {(data: WeaponSkillData) => void} [onBlock] - run when the sword bearer blocks
 * @prop {boolean} [legendary] - rarity
 * 
 * @typedef WeaponSkillData
 * @prop {ItemStack} item
 * @prop {Player} p
 * 
 * @typedef SmithData
 * @prop {number} [smithId] - only if a smith is a player
 * @prop {string} smithName
 * @prop {boolean} showAuthor
 * 
 * @typedef {keyof typeof WeaponSkillsSystem.skills} WeaponSkillId
 * 
 * @typedef {Record<WeaponSkillId, number>} WeaponSkillsList - skills and their levels. This object records to an item
 */


export class WeaponSkillsSystem {
    /** 
     * All the weapon skills
     * @satisfies {Record<string, WeaponSkill>} 
     */
    static skills = {
        damage: {}, // +0.5 damage
        handy: {}, // -0.5 weight
        balanced: {}, // +Speed when holding it
        painful: {}, // Blind opponent
        massive: {}, // Slow opponent
        repair: {}, // Repair this item
        rat_slayer: {}, // +1 additional damage VS rats
        training: {}, // +learning speed
        poisoned: {}, // 10% chance to apply poison
        destructive: {},
        soul_stealer: { legendary: true }, // Slightly heals you when dealing damage
        explosive: { legendary: true },
        obsessive: { legendary: true },
    }

    static api = {
        /**
         * Add weapon skill
         * @param {WeaponSkillId} skill 
         */
        addSkill: (skill, item) => {
            const skills = this.api.getSkills(item)
            if (Object.hasOwn(skills, skill)) skills[skill]++
            else skills[skill] = 1
            sDP(item, 'skills', skills)
        },

        /**
         * Get weapon skills
         * @param {ItemStack} item 
         * @returns 
         */
        getSkills: (item) => {
            return gDP(item, 'skills', {})
        },

        /**
         * Show UI. Triggers with /weapon command
         * @param {Player} p 
         */
        showUI: (p) => {
            const form = new CustomForm(p, 'Weapon system')
            const item = getItem(p, 'mainhand')
            const hasWeapon = item?.getTags()?.includes('is_weapon')

            if (hasWeapon) {
                /** @type {SmithData} */
                const smithData = gDP(item, 'smithData', this.api.private.getSmithData(p))

                if (p.id === smithData.smithId) {
                    const showSmithNameO = new ObservableBoolean(smithData.showAuthor, { clientWritable: true })
                    showSmithNameO.subscribe(arg => {
                        updateSmithNameVisibleO.setData(getUpdateSmithNameVisibleO())
                        smithData.showAuthor = arg
                        sDP(item, 'smithData', smithData)
                    })

                    const getUpdateSmithNameVisibleO = () => showSmithNameO.getData() && this.api.private.getSmithName(p) !== smithData.smithName
                    const updateSmithNameVisibleO = new ObservableBoolean(getUpdateSmithNameVisibleO())

                    form.label('You crafted this sword')
                    form.spacer()
                    form.toggle('Show smith\'s name', showSmithNameO)
                    form.spacer()
                    form.button('Update smith\'s name on sword', () => {
                        smithData.smithName = this.api.private.getSmithName(p)
                        sDP(item, 'smithData', smithData)
                        updateSmithNameVisibleO.setData(getUpdateSmithNameVisibleO())
                    }, { visible: updateSmithNameVisibleO })
                    form.divider({ visible: updateSmithNameVisibleO })
                    form.spacer()
                }
            }
            else {
                form.label('You aren\'t holding a weapon right now')
                form.divider()
            }

            form.button('View guide', () => {
                form.close()
                this.api.private.showGuide(p)
            })

            form.show().then(() => {
                if (hasWeapon) {
                    this.api.private.saveItemToMainhand(item, p)
                }
            })
        },

        /**
         * Process an item for a thirst time
         * @param {ItemStack} item 
         * @param {Player} p
         */
        thirstProcessing: (item, p, slot) => {
            if (!item.getTags().includes('is_weapon')) return
            if (gDP(item, 'everHolded')) return
            sDP(item, 'everHolded', true)

            const container = p.getComponent(EntityComponentTypes.Inventory).container
            /** @type {SmithData} */
            const smithData = this.api.private.getSmithData(p)
            sDP(item, 'smithData', smithData)

            sDP(item, 'xp', 0)
            sDP(item, 'level', 0)
            sDP(item, 'availableUpgrades', 0)


            this.api.private.saveItemToInventory(item, container, slot)
        },

        /**
         * Increase mainhand weapon's XP
         * Can only work when player is holding the weapon in mainhand
         * @param {Player} p
         * @param {ItemStack} item 
         * @param {number} accrue 100 = 0 -> 1 level
         */
        increaseXP: (p, accrue) => {
            const item = getItem(p, 'mainhand')
            if (!item || !item?.getTags().includes('is_weapon')) return

            let xp = gDP(item, 'xp', 0)
            let level = gDP(item, 'level', 0)
            let availableUpgrades = gDP(item, 'availableUpgrades', 0)

            if (accrue <= 0) return

            // Cut by level
            accrue /= (1.92 ** level)
            xp += accrue

            // Check for level upgrade
            if (xp >= 100) {
                xp = 0
                level++
                availableUpgrades++

                p.sendMessage(`§e${fl(p, 'weapon_skills.on_upgrade.levelup')}§r§f: §a${level}`)
                sl(p, 'weapon_skills.on_upgrade.pick_upgrades', [availableUpgrades])

                const hasEverUpgradedWeapon = gDP(p, 'hasEverUpgradedWeapon', false)
                if (!hasEverUpgradedWeapon) {
                    p.sendMessage(fl(p, 'weapon_skills.on_upgrade.how_to_upgrade'))
                    sDP(p, 'hasEverUpgradedWeapon', true)
                }
            }

            sDP(item, 'xp', xp)
            sDP(item, 'level', level)
            sDP(item, 'availableUpgrades', availableUpgrades)

            this.api.private.saveItemToMainhand(item, p)
        },

        private: {
            /**
             * Show an Arx weapon guide to player
             * @param {Player} p 
             */
            showGuide: (p) => {
                const form = new CustomForm(p, 'Guide on weapon skill system')
                form.label('BlaBlaBla')
                form.divider()
                form.button('Back', () => {
                    form.close()
                    this.api.showUI(p)
                })
                form.show()
            },

            /**
             * Get SmithData
             * @param {Player} p 
             * @returns {SmithData}
             */
            getSmithData: (p) => {
                return {
                    showAuthor: true,
                    smithId: p.id,
                    smithName: this.api.private.getSmithName(p),
                }
            },

            /**
             * Create a lore string and assign it to item
             * @param {ItemStack} item 
             */
            createLore(item) {
                let lore = '§r'

                // XP data
                const xp = gDP(item, 'xp')
                const level = gDP(item, 'level')
                const availableUpgrades = gDP(item, 'availableUpgrades')

                let skillColor
                if (level <= 1) skillColor = '§7'
                else if (level <= 3) skillColor = '§a'
                else if (level <= 5) skillColor = '§b'
                else if (level <= 7) skillColor = '§g'
                else if (level <= 9) skillColor = '§e'
                else if (level <= 11) skillColor = '§c'
                else skillColor = '§d'

                if (availableUpgrades > 0) {
                    lore += `\n§a${availableUpgrades}§f skill(s) available\nUse §d/weapon§f to pick a skill\n\n`
                } 
                lore += `${skillColor}${level}§f level\n`
                lore += `§5${Math.floor(xp)}/100 xp gained`

                // Smith data
                /** @type {SmithData} */
                const smithData = gDP(item, 'smithData')
                if (smithData?.showAuthor) {
                    lore += '\n\n§o'
                    lore += `Made by ${smithData.smithName}`
                }
                if (lore) item.setLore([lore])
                else item.setLore([])
            },

            getSmithName: (p) => gDP(p, 'name'),

            /**
             * Save item to player's mainhand
             * Creates lore
             * @param {ItemStack} item 
             * @param {Player} p 
             */
            saveItemToMainhand: (item, p) => {
                this.api.private.createLore(item)
                const equippable = p.getComponent(EntityComponentTypes.Equippable)
                equippable.setEquipment(EquipmentSlot.Mainhand, item)
            },

            /**
             * Save item to player's inventory
             * Creates lore
             * @param {ItemStack} item 
             * @param {Container} container
             * @param {number} slot
             */
            saveItemToInventory: (item, container, slot) => {
                this.api.private.createLore(item)
                container.setItem(slot, item)
            },
        }
    }
}