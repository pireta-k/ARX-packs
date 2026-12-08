// Подбрасывание
import { sl } from "../../lang/fetchLocalization"

export function classicTossing(player, power) {
    player.addEffect('levitation', 20, { amplifier: power, showParticles: false })
}