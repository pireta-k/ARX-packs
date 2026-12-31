// Imports
import { getEntityFamilies } from '../_main';
import { system, MolangVariableMap } from "@minecraft/server"
import { spellRegistry } from './spells/_spellRegistry';
import { rayCast } from './rayCast';
import { EffectStacker } from '../effectStacker';
import { vector } from '../arxLib/3d';
import { gDP } from '../arxLib/dp';

/**
 * Builds the spellData object carrying everything a spell handler may need (initiator, area flag, ray/area targets).
 * @param {import("@minecraft/server").Player} player
 * @param {string} runeSequence
 * @returns {{initiator: import("@minecraft/server").Player, isAreaSpell: boolean, spellDistance?: number, rayTarget?: import("@minecraft/server").Entity, rayCast?: {path: {from: import("@minecraft/server").Vector3, to: import("@minecraft/server").Vector3, type: string}[], target?: import("@minecraft/server").Entity}, areaRayPaths: {from: import("@minecraft/server").Vector3, to: import("@minecraft/server").Vector3, type: string}[], targets: import("@minecraft/server").Entity[], singleTarget?: import("@minecraft/server").Entity}}
 */
export function prepareSpellData(player, runeSequence) {
    // Vars
    const spellData = {}
    const spellObj = spellRegistry[runeSequence]
    const isRay = spellObj.rayCast !== false
    let spellDistance = undefined

    // === BASIC DATA ===

    // Initiator
    spellData.initiator = player

    // Определяем, по площади ли заклинание? Если оно содержит руну area, то по площади
    const isAreaSpell = runeSequence.includes("area")
    spellData.isAreaSpell = isAreaSpell

    // === RAY === 
    if (isRay) {
        // Range
        let spellDistance = EffectStacker.get('spellDistance').count(player)
        spellData.spellDistance = spellDistance
        const rayCastResult = isAreaSpell ? undefined : rayCast(player, spellDistance)
        spellData.rayTarget = rayCastResult?.target
        spellData.rayCast = rayCastResult
        spellData.areaRayPaths = []
    }

    // === TARGETS ====
    {
        // Определяем объекты целей
        let targets = []

        // AREA spell
        if (isAreaSpell) {
            const areaTargetData = getAreaTargets(player, spellDistance)
            targets = areaTargetData.targets
            spellData['areaRayPaths'] = areaTargetData.paths
        }
        // RAY spell
        else if (isRay) {
            targets = spellData.rayTarget ? [spellData.rayTarget] : []
        }
        // ON-SELF spell
        else {
            targets = [player]
        }

        // Записываем в массив
        spellData['targets'] = targets

        // Создаем только если цель одна
        spellData['singleTarget'] = targets.length === 1 ? targets[0] : undefined
    }

    return spellData
}

/**
 * Main spell cast entry point. Runs a spell directly without checking its required conditions.
 * @param {import("@minecraft/server").Player} player
 * @param {string} runeSequence
 * @param {object} [spellData] Prepared spell data; built from the rune sequence when omitted.
 * @returns {'noSpell'|'noValidEntity'|'wrongEntityType'|'ok'}
 */
export function castJSSpell(player, runeSequence, spellData = undefined) {
    // Получаем нужное нам заклинание из реестра
    const spell = spellRegistry[runeSequence];
    if (!spell) return 'noSpell'

    // Получем spellData
    spellData = spellData ?? prepareSpellData(player, runeSequence)

    spawnRayTrail(spellData, spell.color)

    if (spellData.targets.length === 0) return 'noValidEntity'

    // Вызов обработчика конкретного заклинания с нужными данными для каждой сущности
    let successfulCastsCounter = 0
    let wasWrongEntityType = false
    spellData['successfulTargets'] = []

    for (const entity of spellData.targets) {
        // Проверка onlyOnPlayers: true
        if (spell.onlyOnPlayers === true && entity.typeId !== 'minecraft:player') {
            wasWrongEntityType = true
            continue
        }

        // Активируем заклинание
        const responce = spell.handler(entity, spellData)
        spellData.successfulTargets.push(entity)
        successfulCastsCounter++
    }
    if (successfulCastsCounter === 0 && wasWrongEntityType) return 'wrongEntityType'
    return 'ok'
}

// Create spell trace
/**
 * Spawns the spell's ray particle trail (area: one trail per areaRayPaths segment; single: the rayCast path).
 * @param {{isAreaSpell: boolean, areaRayPaths?: {from: import("@minecraft/server").Vector3, to: import("@minecraft/server").Vector3, type: string}[], initiator: import("@minecraft/server").Entity, rayCast?: {path?: {from: import("@minecraft/server").Vector3, to: import("@minecraft/server").Vector3, type: string}[]}}} spellData
 * @param {string} colorFromSpell
 */
function spawnRayTrail(spellData, colorFromSpell) {
    if (spellData.isAreaSpell) {
        for (const rayPath of spellData.areaRayPaths ?? []) {
            spawnParticleTrail(spellData.initiator, colorFromSpell, 0.25, rayPath)
        }
        return
    }

    const rayPath = spellData.rayCast?.path
    if (rayPath?.length) {
        spawnParticleTrail(spellData.initiator, colorFromSpell, 0.25, rayPath)
    }
}

/**
 * Emits magic-trace particles along a list of ray path segments (universal particles plus softened small ones).
 * @param {import("@minecraft/server").Entity} initiator
 * @param {string} colorFromSpell
 * @param {number} [delayTicks=0.25]
 * @param {{from: import("@minecraft/server").Vector3, to: import("@minecraft/server").Vector3, type: string}[]} [rayPath]
 */
function spawnParticleTrail(initiator, colorFromSpell, delayTicks = 0.25, rayPath = undefined) {
    // Setting up a particle color
    const color = hexToParticleRgb(colorFromSpell) ?? { red: 1, green: 1, blue: 1 }
    const universalMolang = new MolangVariableMap()
    const smallMolang = new MolangVariableMap()
    universalMolang.setColorRGB('variable.color', color)
    smallMolang.setColorRGB('variable.color', softenColor(color, 0.45))

    if (rayPath?.length) {
        let delayOffset = 0
        for (const segment of rayPath) {
            delayOffset += spawnParticleTrailSegment(initiator, segment.from, segment.to, universalMolang, smallMolang, delayTicks, delayOffset)
        }
    }
}

/**
 * Emits universal and small trace particles between two points, spread across delayTicks.
 * @param {import("@minecraft/server").Entity} initiator
 * @param {import("@minecraft/server").Vector3} p0
 * @param {import("@minecraft/server").Vector3} p1
 * @param {import("@minecraft/server").MolangVariableMap} universalMolang
 * @param {import("@minecraft/server").MolangVariableMap} smallMolang
 * @param {number} delayTicks
 * @param {number} [delayOffset=0]
 * @returns {number} Total ticks the segment took (universalSteps * delayTicks).
 */
function spawnParticleTrailSegment(initiator, p0, p1, universalMolang, smallMolang, delayTicks, delayOffset = 0) {
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const dz = p1.z - p0.z;

    const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const universalSteps = Math.max(2, Math.round(distance * 1))
    const smallSteps = Math.max(2, Math.round(distance * 2))

    // Big particles
    for (let i = 1; i <= universalSteps; i++) {
        const t = i / universalSteps;
        const x = p0.x + dx * t;
        const y = p0.y + dy * t;
        const z = p0.z + dz * t;

        system.runTimeout(() => {
            initiator.dimension.spawnParticle('arx:magic_trace_universal', { x, y, z }, universalMolang);
        }, delayOffset + (i - 1) * delayTicks);
    }

    // Small particles
    for (let i = 1; i <= smallSteps; i++) {
        const t = i / smallSteps;
        const x = p0.x + dx * t;
        const y = p0.y + dy * t;
        const z = p0.z + dz * t;

        system.runTimeout(() => {
            initiator.dimension.spawnParticle('arx:magic_trace_small', { x, y, z }, smallMolang);
        }, delayOffset + (i - 1) * delayTicks / 2);
    }

    return universalSteps * delayTicks
}

/**
 * Parses a '#rrggbb' hex color into normalized 0..1 rgb components.
 * @param {string} hex
 * @returns {{red: number, green: number, blue: number}|undefined}
 */
function hexToParticleRgb(hex) {
    if (hex) {
        const r = parseInt(hex.slice(1, 3), 16) / 255;
        const g = parseInt(hex.slice(3, 5), 16) / 255;
        const b = parseInt(hex.slice(5, 7), 16) / 255;
        return { red: r, green: g, blue: b };
    }
}

/**
 * Blends a color toward white by a given strength (0..1).
 * @param {{red: number, green: number, blue: number}} color
 * @param {number} [strength=0.5]
 * @returns {{red: number, green: number, blue: number}}
 */
function softenColor(color, strength = 0.5) {
    return {
        red: color.red * strength + (1 - strength),
        green: color.green * strength + (1 - strength),
        blue: color.blue * strength + (1 - strength)
    }
}

/**
 * Collects entities visible to the caster within spellDistance (excludes furniture/untargetable families) and their visible hit points.
 * @param {import("@minecraft/server").Player} player
 * @param {number} spellDistance
 * @returns {{targets: import("@minecraft/server").Entity[], paths: {from: import("@minecraft/server").Vector3, to: import("@minecraft/server").Vector3, type: string}[]}}
 */
function getAreaTargets(player, spellDistance) {
    const targets = []
    const paths = []
    const from = player.getHeadLocation()
    const candidates = player.dimension.getEntities({ location: player.location, maxDistance: spellDistance })
        .filter(entity => !getEntityFamilies(entity).includes('furniture'))
        .filter(entity => !getEntityFamilies(entity).includes('untargetable'))

    for (const entity of candidates) {
        const visiblePoint = getVisibleEntityPoint(player, entity, from, spellDistance)
        if (!visiblePoint) continue

        targets.push(entity)
        if (!(entity === player || (gDP(entity, 'id') != null && gDP(entity, 'id') === gDP(player, 'id')))) {
            paths.push([{ from, to: visiblePoint, type: 'entity' }])
        }
    }

    return { targets, paths }
}

/**
 * First entity target point not occluded by a solid block along the ray from the caster.
 * @param {import("@minecraft/server").Player} player
 * @param {import("@minecraft/server").Entity} entity
 * @param {import("@minecraft/server").Vector3} from
 * @param {number} spellDistance
 * @returns {import("@minecraft/server").Vector3|undefined}
 */
function getVisibleEntityPoint(player, entity, from, spellDistance) {
    if (entity === player || (gDP(entity, 'id') != null && gDP(entity, 'id') === gDP(player, 'id'))) return from

    for (const point of getEntityTargetPoints(entity)) {
        const directionRaw = vector.subtract(point, from)
        const distance = vector.getLength(directionRaw)
        if (distance > spellDistance || distance === 0) continue

        const direction = vector.normalize(directionRaw)
        let blockHit
        try {
            blockHit = player.dimension.getBlockFromRay(from, direction, {
                maxDistance: Math.max(0, distance - 0.2),
                includeLiquidBlocks: false,
                includePassableBlocks: false
            })
        } catch {
            blockHit = undefined
        }

        if (!blockHit?.block) return point
    }

    return undefined
}

/**
 * Candidate points on an entity used for ray hit-testing (head, body, feet).
 * @param {import("@minecraft/server").Entity} entity
 * @returns {import("@minecraft/server").Vector3[]}
 */
function getEntityTargetPoints(entity) {
    const points = []
    try {
        points.push(entity.getHeadLocation())
    } catch { }

    if (entity.location) {
        points.push({
            x: entity.location.x,
            y: entity.location.y + 1,
            z: entity.location.z
        })
        points.push(entity.location)
    }

    return points
}