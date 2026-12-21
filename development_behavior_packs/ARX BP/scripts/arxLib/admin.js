import { Player, world } from "@minecraft/server"

/**
 * Return true if the playes is admin. 
 * Admin means that the player has admin Minecraft permissions level
 * @param {Player} player 
 * @returns 
 */
export function isAdmin(player) {
    return player.playerPermissionLevel == 2
}

/**
 * Return all admins
 * @returns {Player[]}
 */
export function getAdmins() {
    return world.getPlayers().filter(player => isAdmin(player))
}

/**
 * Return the hoster (the first player in the world's player list)
 * @returns {Player | undefined}
 */
export function getHoster() {
    return world.getPlayers()[0]
}