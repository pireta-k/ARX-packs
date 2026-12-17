import { Player } from "@minecraft/server";
import { gDP, sDP } from "../arxLib/dp";
import { sl } from "../lang/fetchLocalization";
import { Chat } from "../chat";

/**
 * Consume fiolix
 * @param {Player} p
 * @param {number} power - 10 - very low dose, 100 - moderate dose, 200 - high dose
 */
export function consumeFiolix(p, power) {
    const fiolixDPName = 'fiolix'

    const isFirstTime = gDP(p, 'hasEverUsedFiolix') ?? false
    sDP(p, 'hasEverUsedFiolix', true)

    const valueBefore = gDP(p, fiolixDPName) ?? 0
    const valueAfter = valueBefore + power
    sDP(p, fiolixDPName, valueAfter)

    let key
    if (valueBefore < 200) key = 'fiolix.reaction.best'
    else if (valueBefore < 400) key = 'fiolix.reaction.good'
    else if (valueBefore < 600) key = 'fiolix.reaction.bad'
    else key = 'fiolix.reaction.horrible'

    new Chat.Message(p, key, { contentIsLocalizationKey: true, type: 'thought' }).send()
}