// Операции с навыками

import { gDP, iDP, sDP } from './arxLib/dp'
import { Player } from '@minecraft/server'
import { fl } from './lang/fetchLocalization'
import { EffectStacker } from './effectStacker'
import { CustomForm, ObservableBoolean, ObservableString } from '@minecraft/server-ui'
import { RELEASE } from './_main'

/**
 * A skill in Arx XP system
 * @typedef {keyof typeof skills} Skill
 */

/** Arx XP system. Contains only static functions */
export class XP {
    /**
     * Increase player's skill progress. 
     * @param {Player} player 
     * @param {Skill} skill 
     * @param {number} inputValue - number to increase. Ignores negative. +100 means 0 -> 1 lvl upgarde
     */
    static increaseSkillProgress(player, skill, inputValue) {
        if (inputValue <= 0) return

        if (!(skill in skills)) {
            console.warn(`Trying to increase progress of a non-existent skill ${skill}`)
            return
        }

        const gm = player.getGameMode()
        if (gm === 'Creative' || gm === 'Spectator') return

        const progressDP = this.#getProgressDP(skill)

        // Define increaseValue
        let increaseValue = inputValue / (1.92 ** this.getLevel(player, skill))

        // XP mult
        const increaseMultiplier = EffectStacker.get('xpBonus').count(player)
        increaseValue *= increaseMultiplier

        // Write XP to player
        iDP(player, progressDP, increaseValue)

        // Level-up if needed
        if (this.getProgress(player, skill) >= 100) {
            this.#increaseSkillLevel(player, skill)
        }
    }

    /**
     * Get player's skill level
     * @param {Player} player 
     * @param {Skill} skill 
     * @returns {number}
     */
    static getLevel(player, skill) {
        return gDP(player, this.#getLevelDP(skill), 0)
    }

    /**
     * Get player's progerss of a skill from 0 to 100
     * @param {Player} player 
     * @param {Skill} skill 
     * @returns {number}
     */
    static getProgress(player, skill) {
        return gDP(player, this.#getProgressDP(skill), 0)
    }

    /**
     * Get progress DP for a skill
     * @param {Skill} skill 
     * @returns {string}
     */
    static #getProgressDP(skill) { return `skill:${skill}_progress` }

    /**
     * Get level DP for a skill
     * @param {Skill} skill 
     * @returns {string}
     */
    static #getLevelDP(skill) { return `skill:${skill}_level` }

    /**
     * Increase player's skill level. Ignores math. All math is calculated in increaseSkillPregress()
     * @param {Player} player 
     * @param {Skill} skill 
     */
    static #increaseSkillLevel(player, skill) {
        if (!(skill in skills)) {
            console.warn(`Trying to increase as level of a non-existent skill ${skill}`)
            return undefined
        }

        // Set values
        iDP(player, this.#getLevelDP(skill))
        sDP(player, this.#getProgressDP(skill), 0)

        // Report
        const newLevel = this.getLevel(player, skill)
        player.runCommand('playsound player.skill.levelUp @s ~ ~ ~')
        player.sendMessage(`${this.#getSkillIcon(skill, newLevel)} §e§l${fl(player, 'skills.levelup')}§r§f: ${skills[skill].nameRU}§f: §a${newLevel}\n`)
    }

    /** 
     * Reset all skills
     * @param {Player} player 
     */
    static wipeSkills(player) {
        for (const skill in skills) {
            sDP(player, this.#getProgressDP(skill), 0)
            sDP(player, this.#getLevelDP(skill), 0)
        }
    }

    /**
     * Clear progress of all skills (but not levels)
     * @param {Player} player 
     */
    static wipeSkillsProgress(player) {
        for (const skill in skills) {
            sDP(player, this.#getProgressDP(skill), 0)
        }
    }

    /**
     * Get E-symbol code of an icon
     * @param {Skill} skill 
     * @param {number} level 
     * @returns {string}
     */
    static #getSkillIcon(skill, level) {
        // Базовый символ
        const base = 0xE000
        // Смещение
        const offsetByLevel = level < 15 ? Math.floor(level / 2) : 7
        const offset = skills[skill].iconIndex * 16 + offsetByLevel
        return String.fromCodePoint(base + offset)
    }

    /**
     * Show skills UI to a player
     * @param {Player} p 
     */
    static showUI(p) {
        const hasNeverSeenSkillDescriptionO = new ObservableBoolean(!gDP(p, 'hasEverSeenSkillDescription', false))
        // Collect all skills and their data
        const skillsArray = Object.keys(skills).map(skill => {
            const descriptionVisibleO = new ObservableBoolean(false)
            const buttonText = new ObservableString('Details')
            const level = Math.max(0, this.getLevel(p, skill))
            const progress = this.getProgress(p, skill)
            const comparativeProgress = level * 1000 + progress
            return { skill, level, progress, comparativeProgress, descriptionVisibleO, buttonText }
        })
        skillsArray.sort((a, b) => b.comparativeProgress - a.comparativeProgress)

        const form = new CustomForm(p, fl(p, 'skills.form.title'))
        // Tip
        form.label(fl(p, 'skills.form.tip'), { visible: hasNeverSeenSkillDescriptionO })
        form.spacer({ visible: hasNeverSeenSkillDescriptionO })
        form.divider({ visible: hasNeverSeenSkillDescriptionO })

        for (const item of skillsArray) {
            form.label(XP.getLevel(p, item.skill) + " lv. " + fl(p, `skills.form.${item.skill}.name`))
            form.spacer()
            const textureName = `mana/${Math.floor(item.progress / 5) * 5}`
            form.image(`textures/ui/skills/${textureName}.png?`, RELEASE.uuid, {
                onClick: () => {
                    sDP(p, 'hasEverSeenSkillDescription', true)
                    hasNeverSeenSkillDescriptionO.setData(false)
                    const wereDetailsHidden = item.descriptionVisibleO.getData()
                    item.descriptionVisibleO.setData(!wereDetailsHidden)
                    item.buttonText.setData(wereDetailsHidden ? 'Details' : 'Hide details')
                }
            })
            form.label(`Progress: ${Math.floor(XP.getProgress(p, item.skill))}%`, { visible: item.descriptionVisibleO })
            form.spacer({ visible: item.descriptionVisibleO })
            form.label(`Buff per level: ${fl(p, `skills.form.${item.skill}.buff`)}`, { visible: item.descriptionVisibleO })
            form.spacer({ visible: item.descriptionVisibleO })
            form.label(`How to increrase: ${fl(p, `skills.form.${item.skill}.how_to_increase`)}`, { visible: item.descriptionVisibleO })

            form.divider()
        }
        form.show()
    }
}

// Зарегистрированные навыки
export const skills = {
    'strength': {
        nameRU: "Сила",
        iconIndex: 1,
        color: '§c',
    },
    'endurance': {
        nameRU: "Выносливость",
        iconIndex: 2,
        color: '§6',
    },
    'running': {
        nameRU: "§2Бег",
        iconIndex: 3,
        color: '§2',
    },
    'shooting': {
        nameRU: "§aСтрельба",
        iconIndex: 4,
        color: '§a',
    },
    'mana': {
        nameRU: "§bМана",
        iconIndex: 5,
        color: '§b',
    },
    'mp_regen': {
        nameRU: "§dРегенерация маны",
        iconIndex: 6,
        color: '§d',
    },
    'mp_range': {
        nameRU: "§bДистанция заклинаний",
        iconIndex: 11,
        color: '§b',
    },
    'hp': {
        nameRU: "§eСтойкость",
        iconIndex: 7,
        color: '§e',
    },
    'swimming': {
        nameRU: "§bПлавание",
        iconIndex: 8,
        color: '§b',
    },
    'fortitude': {
        nameRU: "§9Сила духа",
        iconIndex: 9,
        color: '§9',
    },
    'blocking': {
        nameRU: "§vБлокирование",
        iconIndex: 10,
        color: '§v',
    }
}