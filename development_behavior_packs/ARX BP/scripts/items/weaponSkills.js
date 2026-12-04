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
 * @prop {Record<string, WeaponSkillArg>} [args]
 * @prop {WeaponSkillRaritiy} rarity
 * 
 * @typedef {object} WeaponSkillArg
 * @prop {number} [addPerLevel] - For every level, add this to result arg value
 * @prop {number} [static] - Always the same, level doesn't matter
 * 
 * @typedef WeaponSystemEventData
 * @prop {ItemStack} item
 * @prop {Player} p
 * 
 * @typedef SmithData
 * @prop {string} [smithId] - only if a smith is a player
 * @prop {string} smithName
 * @prop {boolean} showAuthor
 * 
 * @typedef {keyof typeof WeaponSkillsSystem.skills} WeaponSkillId
 * 
 * @typedef {keyof typeof WeaponSkillsSystem.rarities} WeaponSkillRaritiy
 * 
 * @typedef {Partial<Record<WeaponSkillId, number>>} WeaponSkillsList - skills and their levels. This object records to an item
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
        // DIVINE
        moreSkills: {
            rarity: 'divine',
            afterPickSkill: (data) => {
                iDP(data.item, 'availableUpgrades', 2)

                return data.item
            }
        },
        slasher: {
            rarity: 'divine',
            args: {
                chanceToIgnoreBlocking: {
                    addPerLevel: 50
                }
            },
        },

        // MYTH
        explosive: {
            rarity: 'myth',
            args: {
                numOfExplosions: {
                    addPerLevel: 1
                }
            },
        },
        dash: {
            rarity: 'myth',
            args: {
                dashRelativePower: {
                    addPerLevel: 1
                }
            },
        },
        obsessive: {
            rarity: 'myth',
            basicStrengthBonus: {
                addPerLevel: 6
            },
            timeSec: {
                static: 10
            },
            coolDownSec: {
                static: 120
            }
        },
        invisible: {
            rarity: 'myth',
            args: {
                invisibleSec: {
                    addPerLevel: 1
                },
                cdSec: {
                    static: 5
                }
            },
        },
        killingMachine: {
            rarity: 'myth',
            args: {
                damageBoostPercent: {
                    addPerLevel: 25
                },
                timeSec: {
                    static: 5
                }
            }
        },

        // LEGEND
        soulStealer: {
            rarity: 'myth',
            args: {
                regenSec: {
                    addPerLevel: 5
                }
            },
        },
        aoe: {
            rarity: 'legend',
            args: {
                radius: {
                    addPerLevel: 1
                },
                damagePercent: {
                    static: 50
                }
            },
        },
        armorPiercer: {
            rarity: 'legend',
            args: {
                ignoresArmorPercent: {
                    addPerLevel: 5
                }
            },
        },
        carnivore: {
            rarity: 'legend',
            args: {
                effectSec: {
                    addPerLevel: 15
                }
            },
        },
        mastersBlade: {
            rarity: 'legend',
            args: {
                weaponXPBonus: {
                    addPerLevel: 120
                }
            },
        },

        // EPIC
        drawer: {
            rarity: 'epic',
            args: {
                additionalCards: {
                    addPerLevel: 1
                }
            },
        },
        painful: {
            rarity: 'epic',
            args: {
                blindSec: {
                    addPerLevel: 3
                }
            },
        },
        crippling: {
            rarity: 'epic',
            args: {
                slowPercent: {
                    static: 25
                },
                slowSec: {
                    addPerLevel: 3
                }
            },
        },
        poisoned: {
            rarity: 'epic',
            args: {
                chancePercent: {
                    addPerLevel: 15
                }
            },

        },
        training: {
            rarity: 'epic',
            args: {
                xpBonusPercent: {
                    addPerLevel: 10
                }
            },
        },
        domination: {
            rarity: 'epic',
            args: {
                victimHPPercentThreshold: {
                    static: 30
                },
                damageBonusPercent: {
                    addPerLevel: 30
                }
            },
        },
        synergy: {
            rarity: 'epic',
            args: {
                reduceAttackCDPercent: {
                    addPerLevel: 10
                }
            },
        },

        // RARE
        repair: {
            rarity: 'rare',
            afterPickSkill: (data) => {
                const durComp = data.item.getComponent(ItemComponentTypes.Durability)
                if (durComp) durComp.damage = 0

                return data.item
            },
        },
        bloody: {
            rarity: 'rare',
            args: {
                bloodPercent: {
                    static: 50
                },
                damageBuffPercent: {
                    addPerLevel: 5
                }
            },
        },
        heavy: {
            rarity: 'rare',
            args: {
                damageBonus: {
                    addPerLevel: 1.5
                },
                weightBonus: {
                    addPerLevel: 1
                }
            },
        },
        guardless: {
            rarity: 'rare',
            args: {
                outcomingDamageBonusPercent: {
                    addPerLevel: 15
                },
                incomingDamageBonusPercent: {
                    addPerLevel: 20
                }
            },
        },
        mass: {
            rarity: 'rare',
            args: {
                damageBonusPercent: {
                    addPerLevel: 15
                }
            },
        },
        ugly: {
            rarity: 'rare',
            args: {
                stress: {
                    addPerLevel: 200
                }
            },
        },

        // UNCOMMON
        balanced: {
            rarity: 'uncommon',
            args: {
                speedBuffPercent: {
                    addPerLevel: 5
                }
            },
        },
        ratSlayer: {
            rarity: 'uncommon',
            args: {
                damageVSRatsBuffPercent: {
                    addPerLevel: 15
                }
            },
        },
        maniacWeapon: {
            rarity: 'uncommon',
            args: {
                damageVSHumansBuffPercent: {
                    addPerLevel: 15
                }
            },
        },
        orbSpawner: {
            rarity: 'uncommon',
            args: {
                numOfOrbsCreated: {
                    addPerLevel: 3
                }
            },
        },
        pillar: { // TO-TEST
            rarity: 'uncommon',
            args: {
                knockbackFromBlockingReductionPercent: {
                    addPerLevel: 25
                }
            },
        },
        beautiful: {
            rarity: 'uncommon',
            args: {
                happinessBuffPerSec: {
                    addPerLevel: 5
                }
            },
        },

        // COMMON
        sharp: {
            rarity: 'common',
            args: {
                attackBuff: {
                    addPerLevel: 0.25
                }
            },
        },
        handy: {
            rarity: 'common',
            args: {
                weightReduction: {
                    addPerLevel: 0.5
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
        mana: {
            rarity: 'common',
            itemFilter: (item) => item.getTags().includes('is_staff'),
            args: {
                manaBonus: {
                    addPerLevel: 3
                }
            },
        },
        manaRegen: {
            rarity: 'common',
            itemFilter: (item) => item.getTags().includes('is_staff'),
            args: {
                mpRegenBonus: {
                    addPerLevel: 0.3
                }
            },
        },
        manualRepair: {
            rarity: 'common',
            afterPickSkill: (data) => {
                const durComp = data.item.getComponent(ItemComponentTypes.Durability)
                if (durComp) durComp.damage = Math.max(0, durComp.damage - Math.floor(durComp.maxDurability * (100 / this.api.getArgValues(data.item, 'manualRepair').repairPercent)))

                return data.item
            },
            args: {
                repairPercent: {
                    static: 33
                }
            },
        },
        adrenaline: { // +10% damage if HP < 50%
            rarity: 'common',
            args: {
                damageBonusPercent: {
                    addPerLevel: 10
                },
                healthThresholdPercent: {
                    static: 50
                }
            },
        },
    }

    static api = {

        /**
         * Get a level of the skill
         * @param {ItemStack} item
         * @param {WeaponSkillId} skillId
         * @returns {number} 
         */
        getSkillLevel: (item, skillId) => {
            if (!item) return undefined
            const skills = this.api.private.getSkills(item)
            return skills[skillId] ?? 0
        },

        /**
         * Checks if a weapon has a skill
         * @param {ItemStack} item 
         * @param {WeaponSkillId} skillId 
         * @returns {boolean}
         */
        hasSkill: (item, skillId) => {
            return this.api.getSkillLevel(item, skillId) > 0
        },

        /**
         * Get values of skill's args
         * @param {ItemStack} item
         * @param {WeaponSkillId} skillId
         * @param {boolean} nextLevel - Count for next level
         * @returns {Record<string, number>} 
         */
        getArgValues: (item, skillId, nextLevel = false) => {
            if (!item?.getTags()?.includes('is_weapon')) return {}

            let skillLevel = WeaponSkillsSystem.api.getSkillLevel(item, skillId)
            if (nextLevel) skillLevel++

            const skillArgs = WeaponSkillsSystem.skills[skillId].args
            if (!skillArgs) return {}
            const result = {}
            for (const [argName, data] of Object.entries(skillArgs)) {
                let value = data.static === undefined ? data.addPerLevel * skillLevel : data.static
                result[argName] = Number(value.toFixed(8))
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

                const hasAnySkill = Object.keys(this.api.private.getSkills(item)).length > 0

                const hideSkillsInInventoryO = new ObservableBoolean(gDP(item, 'hideSkillsInInventory', false), { clientWritable: true })
                hideSkillsInInventoryO.subscribe(arg => {
                    sDP(item, 'hideSkillsInInventory', arg)
                })

                // Skills 
                if (hasAnySkill) {
                    form.button('View skills', () => {
                        form.close()
                        this.api.private.showSkills(p, item)
                    })
                    form.spacer()
                    form.toggle('Hide skills in item description', hideSkillsInInventoryO, { visible: hasAnySkill })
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
             * Show weapon's skills to a player with a form
             * @param {Player} p 
             * @param {ItemStack} item 
             */
            showSkills: (p, item) => {
                const form = new CustomForm(p, 'Skills')
                const skills = this.api.private.getSkills(item)
                for (const skillId in skills) {
                    form.divider()
                    form.image(`textures/ui/weapon_skills/${skillId}.png?`, RELEASE.uuid)
                    form.spacer()
                    form.label(`x${skills[skillId]} ${fl(p, `weapon_skills.skill.${skillId}.name`)}`)
                    form.spacer()
                    const argsArray = Object.values(this.api.getArgValues(item, skillId))
                    form.label(fl(p, `weapon_skills.skill.${skillId}.description`, argsArray))
                }

                form.show().then(() => this.api.showUI(p))
            },

            /**
             * Add weapon skill
             * @param {WeaponSkillId} skill 
             * @param {ItemStack} item
             */
            addSkill: (skill, item) => {
                const skills = this.api.private.getSkills(item)
                if (Object.hasOwn(skills, skill)) skills[skill]++
                else skills[skill] = 1
                sDP(item, 'skills', skills)
            },

            /**
             * Get weapon skills
             * Returns sorted: the most rare go thirst
             * @param {ItemStack} item 
             * @returns {WeaponSkillsList}
             */
            getSkills: (item) => {
                const skills = gDP(item, 'skills', {})
                const order = Object.keys(WeaponSkillsSystem.skills)
                const sorted = {}

                for (const skillId of Object.keys(skills).sort((a, b) => order.indexOf(a) - order.indexOf(b))) {
                    sorted[skillId] = skills[skillId]
                }

                return sorted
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

                const filterSkillId = (skillIdF, rarityIdF) => {
                    return (WeaponSkillsSystem.skills[skillIdF].rarity === rarityIdF)
                        && (!(skillIdF in skillsToPick))
                        && (WeaponSkillsSystem.skills[skillIdF].itemFilter === undefined || WeaponSkillsSystem.skills[skillIdF].itemFilter(item))
                }

                for (let i = 0; i < itemsNum; i++) {

                    const uniqueSeed = seed + i

                    const rarityWeightItems = this.api.private.getRaritiesWeights()
                    rarityWeightItems.forEach(weightItem => {
                        if (!Object.keys(WeaponSkillsSystem.skills).some(skillIdS => filterSkillId(skillIdS, weightItem.item))) weightItem.weight = 0
                    })

                    const rarityId = random.weights(rarityWeightItems, uniqueSeed)
                    const availableSkillIds = Object.keys(this.skills).filter((sk) => filterSkillId(sk, rarityId))
                    const skillId = random.choice(availableSkillIds, uniqueSeed + 10000)

                    skillsToPick[skillId] = {
                        rarityId: rarityId,
                        imagePathO: new ObservableString(`textures/ui/weapon_skills/rarities/${rarityId}.png?`),
                        isRevealed: new ObservableBoolean(false)
                    }
                }

                const form = new CustomForm(p, fl(p, 'weapon_skills.form.pick.title'))

                // Place items
                for (const [skillId, data] of Object.entries(skillsToPick)) {
                    form.divider()
                    form.image(data.imagePathO, RELEASE.uuid, {
                        onClick: () => {
                            data.imagePathO.setData(`textures/ui/weapon_skills/${skillId}.png?`)
                            data.isRevealed.setData(true)
                            p.playSound('random.click')
                        }
                    })
                    const thisLevel = this.api.getSkillLevel(item, skillId)
                    const text = thisLevel === 0 ? 'New skill' : `Upgrade to lv. ${thisLevel + 1}`
                    form.spacer({ visible: data.isRevealed })
                    const skillIdNameLoc = fl(p, `weapon_skills.skill.${skillId}.name`)
                    form.label(`${text}: ${skillIdNameLoc}`, { visible: data.isRevealed })
                    // Descr
                    const argsArray = Object.values(this.api.getArgValues(item, skillId, true))
                    form.spacer({ visible: data.isRevealed })
                    form.label(fl(p, `weapon_skills.skill.${skillId}.description`, argsArray), { visible: data.isRevealed })
                    form.spacer({ visible: data.isRevealed })
                    // Button
                    form.button(`Pick ${skillIdNameLoc}`,
                        () => {
                            // Pick skill
                            form.close()
                            this.api.private.addSkill(skillId, item)
                            iDP(item, 'availableUpgrades', -1)
                            sDP(item, 'seed', this.api.private.getRandomSeed())

                            const afterFunc = this.skills[skillId].afterPickSkill
                            if (afterFunc) {
                                item = afterFunc({ item: item, p: p })
                            }

                            this.api.private.saveItemToMainhand(item, p)
                            this.api.showUI(p)

                        }, { visible: data.isRevealed })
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
                const hasAnySkills = Object.keys(skills).length > 0
                if (hasAnySkills && !gDP(item, 'hideSkillsInInventory')) {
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