import { getScore } from "./arxLib/scoresOperations"
import { gDP, sDP } from "./arxLib/dp"
import { EffectsStacker } from "./effectStacker"

export function weighAnalysis(player) {
    // weighLimit - ограничение переносимого веса, при переходе за который накладывается штраф
    let weighLimit = EffectsStacker.get('weightLimit').count(player)

    // weighLoading - фактическая загруженность игрока
    player.runCommand('function javascript/weigh')

    // Get weighLoading, calculated in "function javascript/weigh"
    let weighLoading = getScore(player, 'weighLoading')
    // От переносимого игрока
    if (player.hasRiders) {
        // Player's butt weight
        weighLoading += 3
        // Grant a weight from a carried player
        const carriedPlayer = player.riders[0]
        if (carriedPlayer) {
            weighLoading += getScore(carriedPlayer, "weighLoading")
        }
    }

    // Отправляем значения в dynamicProperty
    sDP(player, 'weighLimit', weighLimit)
    sDP(player, 'weighLoading', weighLoading)
    const overLoadingSkew = weighLoading - weighLimit
    const overLoading = overLoadingSkew >= 0 ? overLoadingSkew : 0
    sDP(player, 'overLoading', overLoading)
}