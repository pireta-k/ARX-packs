// Imports
import { ruLocalization } from './ru_RU'
import { enLocalization } from './en_US'
import { Entity, Player } from '@minecraft/server'
import { objectClone } from '../arxLib/converters'
import { random } from '../arxLib/random'

// Vars
export const defaultLanguage = 'en_US'
export const langMap = {
    'en_US': enLocalization,
    'ru_RU': ruLocalization
}
const insertionsLimit = 64

/**
 * @typedef {'sendString' | 'sendFalse'} LangErrorBehaviour
 * 
 * @typedef {Record<string, string | string[]>} LocalizationList
 */

/** Fetch Localization. This functions takes a player and textId as input and returns requested text as output.
 * @param {Entity} e - Player
 * @param {string} textId - id of desired text. Looks like game.title.something
 * @param {array} [insertions=[]] - Insertions are words from array that we should insert in text. In raw text, they're marked as $0$, $1$ and so on. $ is special symbol for parcer, and num is an index of insertion in array. 
 * @param {LangErrorBehaviour} [errorBehaviour] 
 * @returns {string}
*/
export function fl(e, textId, insertions = [], errorBehaviour = 'sendString') {

    // Wrong usage
    if (!e || !e.isValid) {
        throw new Error(`Called fl() without textId object for invalid entity`)
    }
    if (!textId) {
        throw new Error(`Called fl() without textId object for e ${e.typeId} with RPName ${e.RPName}`)
    }

    const playerLangId = e instanceof Player ? getPlayerLanguage(e) : defaultLanguage
    let dataFromLocalizationList

    dataFromLocalizationList = langMap[playerLangId][textId]
    // If we haven't found text and we don't use the default lang, try to use default lang.
    if (playerLangId != defaultLanguage && !dataFromLocalizationList) dataFromLocalizationList = langMap[defaultLanguage][textId]

    if (!dataFromLocalizationList) {
        if (errorBehaviour === 'sendString') return `§cNo localization for ${textId} in ${playerLangId}§f`
        else return false
    }

    let returnText

    // Language element is an array
    if (Array.isArray(dataFromLocalizationList)) {
        const availableVariants = objectClone(dataFromLocalizationList)
        if (availableVariants.length === 0) return '§cInternal localization error: Empty array'
        if (availableVariants.length === 1) returnText = availableVariants[0]
        else {
            const propertyName = `locale:${textId}`
            let lastShownVariant = e[propertyName]
            if (lastShownVariant > availableVariants.length - 1) lastShownVariant = undefined

            if (typeof lastShownVariant === 'number') availableVariants.splice(lastShownVariant, 1)
            const pickedVariantIndex = random.int(0, availableVariants.length - 1)
            returnText = availableVariants[pickedVariantIndex]

            e[propertyName] = pickedVariantIndex >= lastShownVariant ? pickedVariantIndex + 1 : pickedVariantIndex
        }
    } else {
        returnText = dataFromLocalizationList
    }

    // Replace insertions with real text
    if (insertions.length > 0) { // If there are any insertions
        for (let i = 0; i < insertionsLimit; i++) { // Every iteration = parcing one insertion in returnText
            const first$ = returnText.indexOf('$')
            const second$ = returnText.indexOf('$', first$ + 1)
            if (first$ === -1 || second$ === -1) break // No insertions to parce
            const arrayIndexOfInsertion = +returnText.slice(first$ + 1, second$)
            if (isNaN(arrayIndexOfInsertion) || arrayIndexOfInsertion < 0 || arrayIndexOfInsertion > insertions.length - 1) break // Something unexpected with index
            const strWithInsertion = returnText.slice(0, first$) + insertions[arrayIndexOfInsertion] + returnText.slice(second$ + 1)
            returnText = strWithInsertion
        }
    }

    // Return
    return returnText
}

/**
 * Send localization. This function is a convenient way to shortly use fl() and permanently send the text to the player as a message.
 * @param {player} player - Player
 * @param {string} textId - Localization key
 * @param {array} insertions - Insertions, same as in fl()
 * @param {string} style - a style for localization, like '§a§o'
 */
export function sl(player, textId, insertions = [], style = '') {
    player.sendMessage(style + fl(player, textId, insertions))
}

// Send chat-like message from system
// Send message from system. Automatically adds all prefixes
export function slfs(player, textId, insertions = []) {
    player.sendMessage('[§dSystem§f] > ' + fl(player, textId, insertions))
}

// Send chat-like message from guide
// Send message from guide. Automatically adds all prefixes
export function slfg(player, textId, insertions = []) {
    player.sendMessage('[§aGuide§f] > ' + fl(player, textId, insertions))
}

/**
 * Check existance of a lang key
 * @param {String} key 
 * @param {String} language 
 * @returns {Boolean}
 */
export function checkLocalization(key, language = defaultLanguage) {
    if (!Object.keys(langMap).includes(language)) {
        console.error(`checkLocalization(): non-existent language <${language}> provided`)
    }
    return key in langMap[language]
}

/**
 * Get player's Arx language
 * Returns player's language as 'en_US' or 'ru_RU' etc.
 * Returns default lang as fallback
 * @param {Player} player 
 * @returns {string}
 */
export function getPlayerLanguage(player) {
    const language = player.clientSystemInfo.locale
    if (!language || typeof language !== 'string') {
        console.warn(`getPlayerLanguage: Unexpected player.clientSystemInfo.locale value got from player ${player.name}: ${language}`)
        return defaultLanguage
    }
    return language in langMap ? language : defaultLanguage
}