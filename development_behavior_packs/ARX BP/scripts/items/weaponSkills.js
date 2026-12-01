import { system, EntityComponentTypes, EquipmentSlot, ItemStack, Player, Container, ItemComponentTypes } from "@minecraft/server"
import { ActionFormData, CustomForm, ObservableBoolean, ObservableString } from "@minecraft/server-ui"
import { gDP, iDP, sDP } from "../arxLib/dp"
import { getItem } from "./getItem"
import { fl, sl } from "../lang/fetchLocalization"
import { obj2str } from "../arxLib/converters"
import { sendToActionBar } from "../core/actionBarCore"
import { random } from "../arxLib/random"
import { RELEASE } from "../_main"

/**
 * @typedef {object} WeaponSkill
 * @prop {(data: WeaponSystemEventData) => ItemStack} [afterPickSkill] - run instantly after a player picked this skill
 * @prop {(item: ItemStack) => boolean} [itemFilter] - can be picked for an item only if this func will return true
 * @prop {Record<string, WeaponSkillArg>} args
 * @prop {WeaponSkillRaritiy} rarity
 * 
 * @typedef {object} WeaponSkillArg
 * @prop {number} addPerLevel
 * 
 * @typedef WeaponSystemEventData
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
 * @typedef {keyof typeof WeaponSkillsSystem.rarities} WeaponSkillRaritiy
 * 
 * @typedef {Record<WeaponSkillId, number>} WeaponSkillsList - skills and their levels. This object records to an item
 */

export class WeaponSkillsSystem {
    static rarities = {
        common: 1,       // Something simple, +- useless
        uncommon: 0.5,   // Iteresting but not really useful
        rare: 0.25,      // Quite useful
        epic: 0.125,     // Good and handy, but still nothing crazy
        legend: 0.0625,  // Cool ability. Might be a little crazy
        myth: 0.03125,   // Very cool ability. Must be crazy and unusual
        divine: 0.015625 // Absolute meta
    }

    /** 
     * All the weapon skills
     * @satisfies {Record<string, WeaponSkill>} 
     */
    static skills = {
        moreSkills: { rarity: 'divine' }, // Grant 2 additional skills to pick
        slasher: { rarity: 'divine' }, // 25% chance to ignore player's blocking


        destructive: { rarity: 'myth' }, // Dash at enemy
        soulStealer: { rarity: 'myth' }, // Slightly heals you when dealing damage
        obsessive: { rarity: 'myth' }, // Blinds you, but grants +6 basic strength for 10 sec. CD 2 min
        invisible: { rarity: 'myth' }, // Makes you invisible for 1 sec after dealing damage. CD 5 sec


        explosive: { rarity: 'legend' }, // Creates an explosion
        drawer: { rarity: 'legend' }, // +1 to available skills to pick
        skullCrusher: { rarity: 'legend' }, // deals more damage when falling
        aoe: { rarity: 'legend' }, // Your attack can damage other enities in 0.8 radius
        armorPiercer: { rarity: 'legend' }, // 8% of your damage ignores enemy's armor 
        killingMachine: { rarity: 'legend' }, // When you kill an enemy, clears your CD, gives +3 damage for 5 sec and heals you


        painful: { rarity: 'epic' }, // Blind opponent
        stunning: { rarity: 'epic' }, // Slow opponent
        poisoned: { rarity: 'epic' }, // 10% chance to apply poison
        training: { rarity: 'epic' }, // +10% learning speed when holding this weapon
        carnivore: { rarity: 'epic' }, // Saturates you when you kill an animal
        domination: { rarity: 'epic' }, // If entity's hp is less then 30%, deal 10% more damage


        repair: { rarity: 'rare' }, // Repair this item
        bloody: { rarity: 'rare' }, // Spawn more blood
        heavy: { rarity: 'rare' }, // +1 weigth and +0.5 damage
        mastersBlade: { rarity: 'rare' }, // this weapon gains +10% XP
        guardless: { rarity: 'rare' }, // Your strikes deal +15% damage, but when you get striked, damage will be +20%
        mass: { rarity: 'rare' }, // If you're overloaded and attacking, your damage +10%, but you'll slowdown a little

        balanced: { rarity: 'uncommon' }, // +10% speed when holding it
        ratSlayer: { rarity: 'uncommon' }, // +15% damage VS rats
        fast: { rarity: 'uncommon' }, // +5% speed after dealing damage. Lasts for 10 seconds
        hunter: { rarity: 'uncommon' }, // +7% damage VS humans
        scavanger: { rarity: 'uncommon' }, // Creates additional XP orbs after killing

        sharp: { // +0.2 damage
            rarity: 'common',
            args: {
                attackBuff: {
                    addPerLevel: 0.2
                }
            },
        },
        handy: { // -0.4 weight
            rarity: 'common',
            args: {
                weightReduction: {
                    addPerLevel: -0.4
                }
            },
        },
        parry: { // Block right before getting attacked and reduce your CD
            rarity: 'common',
            itemFilter: (item) => !item.getTags().includes('is_staff'),
            args: {
                cdReductionSec: {
                    addPerLevel: 0.5
                }
            },
        },
        mana: { // +3 mana when holding this item
            rarity: 'common',
            itemFilter: (item) => item.getTags().includes('is_staff'),
            args: {
                manaBonus: {
                    addPerLevel: 3
                }
            },
        },
        manaRegen: { // +0.3 mana per second when holding this item
            rarity: 'common',
            itemFilter: (item) => item.getTags().includes('is_staff'),
            args: {
                mpRegenBonus: {
                    addPerLevel: 0.3
                }
            },
        },
        manualRepair: { // Restore 33% of this item's durability
            rarity: 'common',
            afterPickSkill: (data) => {
                const durComp = data.item.getComponent(ItemComponentTypes.Durability)
                if (durComp) durComp.damage = Math.max(0, durComp.damage - Math.floor(durComp.maxDurability * 0.33))

                return data.item
            }
        },
        adrenaline: { rarity: 'common' }, // +10% damage if HP < 50%
    }

    static api = {

        /**
         * Get a level of the skill
         * @param {ItemStack} item
         * @param {WeaponSkillId} skillId
         * @returns {number} 
         */
        getSkillLevel: (item, skillId) => {
            const skills = this.api.private.getSkills(item)
            return skills[skillId] ?? 0
        },

        /**
         * Get values of skill's args
         * @param {ItemStack} item
         * @param {WeaponSkillId} skillId
         * @param {boolean} nextLevel - Count for next level
         * @returns {Record<string, number>} 
         */
        getArgValues: (item, skillId, nextLevel = false) => {
            let skillLevel = this.api.getSkillLevel(item, skillId)
            if (nextLevel) skillLevel++
            const skillArgs = this.skills[skillId].args
            if (!skillArgs) return {}
            const result = {}
            for (const [argName, data] of Object.entries(skillArgs)) {
                result[argName] = data.addPerLevel * skillLevel
            }
            return result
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
                // XP
                let xp = gDP(item, 'xp', 0)
                let level = gDP(item, 'level', 0)
                let availableUpgrades = gDP(item, 'availableUpgrades', 0)

                const xpToShow = Math.floor(xp)

                form.divider()
                form.header(`${level} level`)
                form.spacer()
                form.label(`${xpToShow}/100 xp gained`)
                form.label(`Available upgrades: ${availableUpgrades}`)
                form.spacer()

                if (availableUpgrades > 0) {
                    form.button('Pick a skill', () => {
                        form.close()
                        this.api.private.pickSkill(p, item)
                    })
                    form.spacer()
                }

                form.divider()

                // Smith data
                /** @type {SmithData} */
                const smithData = gDP(item, 'smithData', this.api.private.getSmithData(p))

                if (p.id === smithData.smithId) {
                    form.header('Smith\'s options')
                    form.spacer()

                    const showSmithNameO = new ObservableBoolean(smithData.showAuthor, { clientWritable: true })
                    showSmithNameO.subscribe(arg => {
                        updateSmithNameVisibleO.setData(getUpdateSmithNameVisibleO())
                        smithData.showAuthor = arg
                        sDP(item, 'smithData', smithData)
                    })

                    const oldComment = gDP(item, 'comment', '')
                    const comment = new ObservableString(oldComment, { clientWritable: true })
                    comment.subscribe(arg => {
                        if (comment) sDP(item, 'comment', arg)
                    })

                    const getUpdateSmithNameVisibleO = () => showSmithNameO.getData() && this.api.private.getSmithName(p) !== smithData.smithName
                    const updateSmithNameVisibleO = new ObservableBoolean(getUpdateSmithNameVisibleO())

                    form.label('You crafted this sword')
                    form.spacer()
                    form.toggle('Show smith\'s name', showSmithNameO)
                    form.button('Update smith\'s name on sword', () => {
                        smithData.smithName = this.api.private.getSmithName(p)
                        sDP(item, 'smithData', smithData)
                        updateSmithNameVisibleO.setData(getUpdateSmithNameVisibleO())
                    }, { visible: updateSmithNameVisibleO })
                    form.spacer({ visible: updateSmithNameVisibleO })
                    form.textField('Description', comment)
                    form.spacer()
                }
            }
            else {
                form.label('You aren\'t holding a weapon right now')
                form.divider()
            }

            form.header('Info')
            form.spacer()
            form.button('How it works', () => {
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
            sDP(item, 'seed', this.api.private.getRandomSeed())


            this.api.private.saveItemToInventory(p, item, container, slot)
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
                p.runCommand('playsound player.skill.levelUp @s ~ ~ ~')
                sendToActionBar(p, 'weapon_upgrade', fl(p, 'weapon_skills.on_upgrade.actionbar_msg'), 50)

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
             * Add weapon skill
             * @param {WeaponSkillId} skill 
             */
            addSkill: (skill, item) => {
                const skills = this.api.private.getSkills(item)
                if (Object.hasOwn(skills, skill)) skills[skill]++
                else skills[skill] = 1
                sDP(item, 'skills', skills)
            },

            /**
             * Get weapon skills
             * @param {ItemStack} item 
             * @returns {WeaponSkillsList}
             */
            getSkills: (item) => {
                return gDP(item, 'skills', {})
            },

            /**
             * Pick a skill
             * @param {Player} p 
             * @param {ItemStack} item 
             */
            pickSkill: (p, item) => {
                let seed = gDP(item, 'seed')
                if (seed === undefined) {
                    seed = this.api.private.getRandomSeed()
                    sDP(item, 'seed', seed)
                }

                const itemsNum = 3 + this.api.getSkillLevel(item, 'drawer')
                let skillsToPick = {}
                for (let i = 0; i < itemsNum; i++) {
                    const uniqueSeed = seed + i
                    const rarityId = random.weights(this.api.private.getRaritiesWeights(), uniqueSeed)
                    const availableSkills = Object.keys(this.skills).filter(
                        skillId =>
                            (WeaponSkillsSystem.skills[skillId].rarity === rarityId)
                            && (!(skillId in skillsToPick))
                            && (WeaponSkillsSystem.skills[skillId].itemFilter === undefined || WeaponSkillsSystem.skills[skillId].itemFilter(item))
                    )
                    const skillId = random.choice(availableSkills, uniqueSeed + 10000)

                    skillsToPick[skillId] = {
                        rarityId: rarityId,
                        imagePathO: new ObservableString(`textures/ui/weapon_skills/rarities/${rarityId}.png?`),
                        isRevealed: new ObservableBoolean(false)
                    }
                }

                console.warn(Object.keys(skillsToPick))

                const form = new CustomForm(p, fl(p, 'weapon_skills.form.pick.title'))

                // Place items
                for (const [skillId, data] of Object.entries(skillsToPick)) {
                    form.divider()
                    form.image(data.imagePathO, RELEASE.uuid,
                        {
                            onClick: () => {
                                if (data.isRevealed.getData()) {
                                    // Pick skill
                                    form.close()
                                    this.api.private.addSkill(skillId, item)
                                    iDP(item, 'availableUpgrades', -1)

                                    const afterFunc = this.skills[skillId].afterPickSkill
                                    if (afterFunc) {
                                        item = afterFunc({ item: item, p: p })
                                    }

                                    this.api.private.saveItemToMainhand(item, p)
                                    this.api.showUI(p)
                                }
                                else {
                                    data.imagePathO.setData(`textures/ui/weapon_skills/${skillId}.png?`)
                                    data.isRevealed.setData(true)
                                }

                            }
                        }
                    )
                    const thisLevel = this.api.getSkillLevel(item, skillId)
                    const text = thisLevel === 0 ? 'New skill' : 'Upgrade skill'
                    form.spacer({ visible: data.isRevealed })
                    form.label(`${text}: ${fl(p, `weapon_skills.skill.${skillId}.name`)}`, { visible: data.isRevealed })
                    // Descr
                    const argsArray = Object.values(this.api.getArgValues(item, skillId, true))
                    form.spacer({ visible: data.isRevealed })
                    form.label(fl(p, `weapon_skills.skill.${skillId}.description`, [argsArray]), { visible: data.isRevealed })
                }

                form.show().then(() => { this.api.showUI(p) })
            },

            getRaritiesWeights() {
                if (this.raritiesWithWeights) return this.raritiesWithWeights

                let result = []
                for (const [rarityId, probability] of Object.entries(WeaponSkillsSystem.rarities)) {
                    result.push(
                        {
                            item: rarityId,
                            weight: probability
                        }
                    )
                }

                this.raritiesWithWeights = result
                return result
            },

            /** @type {import("../arxLib/random").WeightItem[] | undefined} */
            raritiesWithWeights: undefined,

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
             * @param {Player} p
             * @param {ItemStack} item 
             */
            createLore: (p, item) => {
                let lore = '§r'

                // XP data
                const xp = gDP(item, 'xp', 0)
                const level = gDP(item, 'level', 0)
                const availableUpgrades = gDP(item, 'availableUpgrades', 0)

                if (availableUpgrades > 0) {
                    lore += `\n§a${availableUpgrades}§f skill(s) available\nUse §9/weapon§f to pick a skill\n\n`
                }
                lore += `${this.api.private.getLevelColor(level)}${level}§f level\n`
                lore += `§9${Math.floor(xp)}/100 xp gained`

                // Skills
                const skills = this.api.private.getSkills(item)
                const hasAnySkills = Object.values(skills).reduce((acc, num) => acc + num, 0) > 0
                if (hasAnySkills) {
                    lore += '\n'
                    for (const skillId in skills) {
                        const lv = skills[skillId]
                        lore += `\n§fx${lv} §9${fl(p, `weapon_skills.skill.${skillId}.name`)}`
                    }
                }

                // Comment
                const comment = gDP(item, 'comment', '')
                if (comment) {
                    lore += '\n\n§o' + comment
                }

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

            getRandomSeed: () => Math.floor(Math.random() * 1000000),

            getSmithName: (p) => gDP(p, 'name'),

            /**
             * @param {number} level
             * @returns {string} 
             */
            getLevelColor(level) {
                if (!level || level <= 1) return '§7'
                else if (level <= 3) return '§a'
                else if (level <= 5) return '§b'
                else if (level <= 7) return '§g'
                else if (level <= 9) return '§e'
                else if (level <= 11) return '§c'
                else return '§d'
            },

            /**
             * Save item to player's mainhand
             * Creates lore
             * @param {ItemStack} item 
             * @param {Player} p 
             */
            saveItemToMainhand: (item, p) => {
                this.api.private.createLore(p, item)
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
            saveItemToInventory: (p, item, container, slot) => {
                this.api.private.createLore(p, item)
                container.setItem(slot, item)
            },
        }
    }
}