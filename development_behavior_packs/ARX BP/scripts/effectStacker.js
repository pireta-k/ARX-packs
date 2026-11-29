import { Player } from "@minecraft/server";

/**
 * @typedef {object} EffectsStackerItem
 * @prop {(p: Player => void)} condition
 * @prop {string} localization
 */

/** A class to stack buffs and debuffs */
class EffectsStacker {
    constructor() {

    }

    /** 
     * Recount effect 
     * @param {Player} p 
     */
    count(p) { }

    /**
     * Recount effects and get text
     * @param {Player} p 
     */
    getTextData(p) { }
}