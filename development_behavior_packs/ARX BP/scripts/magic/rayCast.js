import { getEntityFamilies } from '../_main'
import { gDP } from '../arxLib/dp'
import { vector } from '../arxLib/3d'

/**
 * Result of a ricocheting magic ray cast.
 * @typedef {object} RayCastResult
 * @property {import("@minecraft/server").Entity|undefined} target
 * @property {{from: import("@minecraft/server").Vector3, to: import("@minecraft/server").Vector3, type: 'entity'|'block'|'empty'}[]} path
 * @property {{location: import("@minecraft/server").Vector3, normal: import("@minecraft/server").Vector3, block: import("@minecraft/server").Block}[]} bounces
 * @property {number} bounceCount
 * @property {number} distancePassed
 * @property {'entity'|'distance'|'bounceLimit'|'blocked'} stopReason
 */

const DEFAULT_MAX_BOUNCES = 20
const RAY_EPSILON = 0.05
const ENTITY_HIT_RADIUS = 0.75

/**
 * Casts a magic ray that can ricochet from blocks.
 * @param {import("@minecraft/server").Player} player
 * @param {number} distance
 * @param {{maxBounces?: number}} [options]
 * @returns {RayCastResult}
 */
export function rayCast(player, distance, options = {}) {
    const dimension = player.dimension
    const maxBounces = options.maxBounces ?? DEFAULT_MAX_BOUNCES

    let from = player.getHeadLocation()
    let direction = vector.normalize(player.getViewDirection())
    let distanceLeft = distance
    let distancePassed = 0

    const path = []
    const bounces = []
    const casterId = gDP(player, 'id')

    while (distanceLeft > RAY_EPSILON) {
        const blockHit = getBlockHit(dimension, from, direction, distanceLeft)
        const segmentDistance = blockHit ? blockHit.distance : distanceLeft
        const isFirstSegment = bounces.length === 0
        const entityHit = getEntityHit(dimension, from, direction, segmentDistance, player, isFirstSegment, casterId)

        if (entityHit) {
            path.push({ from, to: entityHit.location, type: 'entity' })
            return {
                target: entityHit.entity,
                path,
                bounces,
                bounceCount: bounces.length,
                distancePassed: distancePassed + entityHit.distance,
                stopReason: 'entity'
            }
        }

        if (!blockHit) {
            path.push({ from, to: vector.sum(from, vector.multiplyScalar({ ...direction }, distanceLeft)), type: 'empty' })
            return {
                target: undefined,
                path,
                bounces,
                bounceCount: bounces.length,
                distancePassed: distance,
                stopReason: 'distance'
            }
        }

        path.push({ from, to: blockHit.location, type: 'block' })
        bounces.push({
            location: blockHit.location,
            normal: blockHit.normal,
            block: blockHit.block
        })

        distanceLeft -= blockHit.distance
        distancePassed += blockHit.distance

        if (bounces.length >= maxBounces) {
            return {
                target: undefined,
                path,
                bounces,
                bounceCount: bounces.length,
                distancePassed,
                stopReason: 'bounceLimit'
            }
        }

        direction = reflect(direction, blockHit.normal)
        if (vector.getLength(direction) === 0) {
            return {
                target: undefined,
                path,
                bounces,
                bounceCount: bounces.length,
                distancePassed,
                stopReason: 'blocked'
            }
        }

        from = vector.sum(blockHit.location, vector.multiplyScalar({ ...blockHit.normal }, RAY_EPSILON))
        distanceLeft -= RAY_EPSILON
        distancePassed += RAY_EPSILON
    }

    return {
        target: undefined,
        path,
        bounces,
        bounceCount: bounces.length,
        distancePassed,
        stopReason: 'distance'
    }
}

/**
 * Traces the ray against the nearest solid block within maxDistance.
 * @param {import("@minecraft/server").Dimension} dimension
 * @param {import("@minecraft/server").Vector3} from
 * @param {import("@minecraft/server").Vector3} direction
 * @param {number} maxDistance
 * @returns {{block: import("@minecraft/server").Block, location: import("@minecraft/server").Vector3, normal: import("@minecraft/server").Vector3, distance: number}|undefined}
 */
function getBlockHit(dimension, from, direction, maxDistance) {
    let hit
    try {
        hit = dimension.getBlockFromRay(from, direction, {
            maxDistance,
            includeLiquidBlocks: false,
            includePassableBlocks: false
        })
    } catch {
        return undefined
    }

    if (!hit?.block) return undefined

    const intersection = getBlockIntersection(from, direction, hit.block.location)
    if (!intersection) return undefined

    const hitDistance = Math.max(RAY_EPSILON, intersection.distance)
    if (hitDistance > maxDistance + RAY_EPSILON) return undefined

    return {
        block: hit.block,
        location: intersection.location,
        normal: intersection.normal,
        distance: hitDistance
    }
}

/**
 * Computes the ray's entry point into an axis-aligned block box.
 * @param {import("@minecraft/server").Vector3} from
 * @param {import("@minecraft/server").Vector3} direction
 * @param {import("@minecraft/server").Vector3} blockLocation
 * @returns {{location: import("@minecraft/server").Vector3, normal: import("@minecraft/server").Vector3, distance: number}|undefined}
 */
function getBlockIntersection(from, direction, blockLocation) {
    const bounds = {
        minX: blockLocation.x,
        maxX: blockLocation.x + 1,
        minY: blockLocation.y,
        maxY: blockLocation.y + 1,
        minZ: blockLocation.z,
        maxZ: blockLocation.z + 1
    }

    let entryDistance = -Infinity
    let exitDistance = Infinity
    let entryNormal = { x: 0, y: 0, z: 0 }

    const x = processAxis(from.x, direction.x, bounds.minX, bounds.maxX, { x: -1, y: 0, z: 0 }, { x: 1, y: 0, z: 0 })
    if (!x) return undefined
    if (x.entryDistance > entryDistance) {
        entryDistance = x.entryDistance
        entryNormal = x.entryNormal
    }
    exitDistance = Math.min(exitDistance, x.exitDistance)

    const y = processAxis(from.y, direction.y, bounds.minY, bounds.maxY, { x: 0, y: -1, z: 0 }, { x: 0, y: 1, z: 0 })
    if (!y) return undefined
    if (y.entryDistance > entryDistance) {
        entryDistance = y.entryDistance
        entryNormal = y.entryNormal
    }
    exitDistance = Math.min(exitDistance, y.exitDistance)

    const z = processAxis(from.z, direction.z, bounds.minZ, bounds.maxZ, { x: 0, y: 0, z: -1 }, { x: 0, y: 0, z: 1 })
    if (!z) return undefined
    if (z.entryDistance > entryDistance) {
        entryDistance = z.entryDistance
        entryNormal = z.entryNormal
    }
    exitDistance = Math.min(exitDistance, z.exitDistance)

    if (entryDistance > exitDistance) return undefined
    if (exitDistance < RAY_EPSILON) return undefined

    const distance = Math.max(entryDistance, RAY_EPSILON)
    const location = vector.sum(from, vector.multiplyScalar({ ...direction }, distance))

    return {
        location,
        normal: entryNormal,
        distance
    }
}

/**
 * Slab intersection for one axis of the block AABB.
 * @param {number} origin
 * @param {number} direction
 * @param {number} min
 * @param {number} max
 * @param {import("@minecraft/server").Vector3} minNormal
 * @param {import("@minecraft/server").Vector3} maxNormal
 * @returns {{entryDistance: number, exitDistance: number, entryNormal: import("@minecraft/server").Vector3}|undefined}
 */
function processAxis(origin, direction, min, max, minNormal, maxNormal) {
    if (Math.abs(direction) < 0.000001) {
        if (origin < min || origin > max) {
            return undefined
        }

        return {
            entryDistance: -Infinity,
            exitDistance: Infinity,
            entryNormal: { x: 0, y: 0, z: 0 }
        }
    }

    const minDistance = (min - origin) / direction
    const maxDistance = (max - origin) / direction

    if (minDistance < maxDistance) {
        return {
            entryDistance: minDistance,
            exitDistance: maxDistance,
            entryNormal: minNormal
        }
    }

    return {
        entryDistance: maxDistance,
        exitDistance: minDistance,
        entryNormal: maxNormal
    }
}

/**
 * Finds the closest entity hit by the ray segment among dimension candidates.
 * @param {import("@minecraft/server").Dimension} dimension
 * @param {import("@minecraft/server").Vector3} from
 * @param {import("@minecraft/server").Vector3} direction
 * @param {number} maxDistance
 * @param {import("@minecraft/server").Entity} caster
 * @param {boolean} isFirstSegment
 * @param {string} casterId
 * @returns {{entity: import("@minecraft/server").Entity, location: import("@minecraft/server").Vector3, distance: number}|undefined}
 */
function getEntityHit(dimension, from, direction, maxDistance, caster, isFirstSegment, casterId) {
    const candidates = dimension.getEntities({
        location: from,
        maxDistance: maxDistance + 2
    })

    let closestHit
    for (const entity of candidates) {
        if (isFirstSegment && isCasterEntity(entity, caster, casterId)) continue
        if (entity.typeId === 'minecraft:item') continue

        const families = getEntityFamilies(entity)
        if (families.includes('untargetable')) continue
        if (families.includes('furniture')) continue

        const hit = getEntityRayHit(entity, from, direction, maxDistance)
        if (!hit) continue
        if (!closestHit || hit.distance < closestHit.distance) closestHit = hit
    }

    return closestHit
}

/**
 * Casts the ray against an entity's candidate target points.
 * @param {import("@minecraft/server").Entity} entity
 * @param {import("@minecraft/server").Vector3} from
 * @param {import("@minecraft/server").Vector3} direction
 * @param {number} maxDistance
 * @returns {{entity: import("@minecraft/server").Entity, location: import("@minecraft/server").Vector3, distance: number}|undefined}
 */
function getEntityRayHit(entity, from, direction, maxDistance) {
    const points = getEntityTargetPoints(entity)
    let closestHit

    for (const point of points) {
        const toPoint = vector.subtract(point, from)
        const projection = vector.dot(toPoint, direction)
        if (projection < RAY_EPSILON || projection > maxDistance + RAY_EPSILON) continue

        const closestPoint = vector.sum(from, vector.multiplyScalar({ ...direction }, projection))
        const missDistance = vector.getLength(vector.subtract(point, closestPoint))
        if (missDistance > ENTITY_HIT_RADIUS) continue

        const hit = {
            entity,
            location: closestPoint,
            distance: projection
        }
        if (!closestHit || hit.distance < closestHit.distance) closestHit = hit
    }

    return closestHit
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
        points.push(entity.location)
        points.push({
            x: entity.location.x,
            y: entity.location.y + 1,
            z: entity.location.z
        })
    }

    return points
}

/**
 * Impact direction of the ray on a victim (last entity path segment).
 * For area spells picks the area segment nearest the victim; falls back to the caster's view direction.
 * @param {{initiator?: import("@minecraft/server").Entity, isAreaSpell?: boolean, areaRayPaths?: {type: string, to: import("@minecraft/server").Vector3}[][], rayCast?: {path?: {type: string}[]}}} spellData
 * @param {import("@minecraft/server").Entity} victim
 * @returns {import("@minecraft/server").Vector3}
 */
export function getRayImpactDirection(spellData, victim) {
    const caster = spellData?.initiator
    const fallback = () => caster?.getViewDirection?.() ?? { x: 0, y: 0, z: 1 }

    let victimPoint
    try {
        victimPoint = victim.getHeadLocation()
    } catch {
        victimPoint = victim.location
    }

    if (spellData?.isAreaSpell && spellData.areaRayPaths?.length) {
        let bestSegment
        let bestDistance = Infinity

        for (const rayPath of spellData.areaRayPaths) {
            const segment = rayPath.find(s => s.type === 'entity')
            if (!segment) continue

            const dist = vector.getLength(vector.subtract(segment.to, victimPoint))
            if (dist < bestDistance) {
                bestDistance = dist
                bestSegment = segment
            }
        }

        if (bestSegment && bestDistance < 3) {
            return directionFromSegment(bestSegment)
        }
    }

    const path = spellData?.rayCast?.path
    if (path?.length) {
        const entitySegment = [...path].reverse().find(s => s.type === 'entity')
        if (entitySegment) {
            return directionFromSegment(entitySegment)
        }
    }

    return fallback()
}

/**
 * Normalized direction of a path segment (falls back to +z if zero-length).
 * @param {{from: import("@minecraft/server").Vector3, to: import("@minecraft/server").Vector3}} segment
 * @returns {import("@minecraft/server").Vector3}
 */
function directionFromSegment(segment) {
    const dir = vector.subtract(segment.to, segment.from)
    const normalized = vector.normalize(dir)
    if (vector.getLength(normalized) === 0) return { x: 0, y: 0, z: 1 }
    return normalized
}

/**
 * Whether the entity is the ray's caster (same reference, id DP, or player name).
 * @param {import("@minecraft/server").Entity} entity
 * @param {import("@minecraft/server").Entity} caster
 * @param {string} casterId
 * @returns {boolean}
 */
function isCasterEntity(entity, caster, casterId) {
    if (!entity || !caster) return false
    if (entity === caster) return true

    const entityId = gDP(entity, 'id')
    if (casterId !== undefined && entityId !== undefined && casterId === entityId) return true

    return entity?.typeId === 'minecraft:player'
        && caster?.typeId === 'minecraft:player'
        && entity?.name === caster?.name
}

/**
 * Reflects a direction vector off a surface normal (bounce).
 * @param {import("@minecraft/server").Vector3} direction
 * @param {import("@minecraft/server").Vector3} normal
 * @returns {import("@minecraft/server").Vector3}
 */
function reflect(direction, normal) {
    return vector.normalize(vector.subtract(direction, vector.multiplyScalar({ ...normal }, 2 * vector.dot(direction, normal))))
}