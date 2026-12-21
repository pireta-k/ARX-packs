import { world, Player } from "@minecraft/server"

/**
 * @typedef {object} Vector4
 * @prop {number} x
 * @prop {number} y
 * @prop {number} z
 * @prop {number} w
 */

/**
 * @typedef {object} VectorXZ
 * @prop {number} x
 * @prop {number} z
 */

/**
 * @typedef {VectorXZ | import("@minecraft/server").Vector2 | import("@minecraft/server").Vector3 | Vector4} VectorAny
 */

export const vector = {
    vectorAxes: ['x', 'y', 'z', 'w'],

    /** 
     * vectorA + vectorB
     * @template {VectorAny} T
     * @param {T} vectorA 
     * @param {T} vectorB
     * @returns {T}
     */
    sum(vectorA, vectorB) {
        let result = {}
        for (const axis of this.vectorAxes) {
            if (Object.hasOwn(vectorA, axis) || Object.hasOwn(vectorB, axis)) {
                result[axis] = (vectorA[axis] ?? 0) + (vectorB[axis] ?? 0)
            }
        }
        return result
    },

    /** 
     * vectorA - vectorB
     * @template {VectorAny} T
     * @param {T} vectorA 
     * @param {T} vectorB
     * @returns {T}
     */
    subtract(vectorA, vectorB) {
        let result = {}
        for (const axis of this.vectorAxes) {
            if (Object.hasOwn(vectorA, axis) || Object.hasOwn(vectorB, axis)) {
                result[axis] = (vectorA[axis] ?? 0) - (vectorB[axis] ?? 0)
            }
        }
        return result
    },

    /** 
     * Normalize vector (turn it to unit vector)
     * @template {VectorAny} T
     * @param {T} vector
     * @returns {T}
     */
    normalize(vector) {
        const length = this.getLength(vector)
        let result = {}
        for (const axis of this.vectorAxes) {
            if (Object.hasOwn(vector, axis)) {
                result[axis] = length === 0 ? 0 : vector[axis] / length
            }
        }
        return result
    },

    /**
     * Get vector length (magnitude)
     * @param {VectorAny} vector
     * @returns {number}
     */
    getLength(vector) {
        let sumOfSquares = 0
        for (const axis of this.vectorAxes) {
            if (Object.hasOwn(vector, axis)) {
                sumOfSquares += vector[axis] ** 2
            }
        }
        return Math.sqrt(sumOfSquares)
    },

    /**
     * Add to vector3's Y value a number (1 by default)
     * @param {import("@minecraft/server").Vector3} vector 
     * @param {Number} [number] 
     */
    upLift(vector, number = 1) {
        return { x: vector.x, y: vector.y + number, z: vector.z }
    },

    /**
     * Turn a vector to a short string
     * @param {import("@minecraft/server").Vector2 | import("@minecraft/server").Vector3 | Vector4} vector 
     * @returns {string}
     */
    vector2str(vector) {
        const values = []
        for (const axis of this.vectorAxes) if (axis in vector) values.push(vector[axis])
        return values.join('|')
    },

    /**
     * Turn a string to a vector
     * @param {string} str 
     * @returns {import("@minecraft/server").Vector2 | import("@minecraft/server").Vector3 | Vector4}
     */
    str2vector(str) {
        if (!str) return {}
        const result = {}
        const items = str.split('|').map(item => +item)
        for (let i = 0; i < items.length; i++) result[this.vectorAxes[i]] = items[i]
        return result
    },

    /**
     * Return a null vector
     * @param {number} [numOfDimensions]
     * @returns {VectorAny}
     */
    null(numOfDimensions) {
        if (typeof numOfDimensions !== 'number' || numOfDimensions > this.vectorAxes.length || numOfDimensions < 1) return undefined
        let result = {}
        for (const axis of this.vectorAxes) result[axis] = 0
        return result
    },

    /**
     * @template {Vector4 | import("@minecraft/server").Vector3 | import("@minecraft/server").Vector2 | VectorXZ} T
     * @param {T} vector 
     * @returns {T}
     */
    invert(vector) {
        for (const axis in vector) {
            vector[axis] = -vector[axis]
        }

        return vector
    },

    /**
     * Scalar multiplication of a vector. Multiplies every axis by multiplier. Mutates the provided vector
     * @template {Vector4 | import("@minecraft/server").Vector3 | import("@minecraft/server").Vector2 | VectorXZ} T
     * @param {T} vector 
     * @param {number} multiplier 
     * @returns {T}
     */
    multiplyScalar(vector, multiplier) {
        for (const axis in vector) {
            vector[axis] *= multiplier
        }

        return vector
    },

    /**
     * Scalar (dot) product of two vectors.
     * Multiplies axes that exist in both vectors
     * @template {VectorAny} T
     * @param {T} vectorA
     * @param {T} vectorB
     * @returns {number}
     */
    dot(vectorA, vectorB) {
        let result = 0
        for (const axis of this.vectorAxes) {
            if (Object.hasOwn(vectorA, axis) && Object.hasOwn(vectorB, axis)) {
                result += vectorA[axis] * vectorB[axis]
            }
        }
        return result
    },

    /**
     * Get angle between two vectors (in radians, from 0 to PI)
     * @template {VectorAny} T
     * @param {T} vectorA
     * @param {T} vectorB
     * @returns {number}
     */
    angleBetween(vectorA, vectorB) {
        const lengthProduct = this.getLength(vectorA) * this.getLength(vectorB)
        if (lengthProduct === 0) return 0

        const cos = Math.max(-1, Math.min(1, this.dot(vectorA, vectorB) / lengthProduct))
        return Math.acos(cos)
    },
}

export const space = {
    /**
     * Is the location in box?
     * @param {import("@minecraft/server").Vector3} boxCornerA 
     * @param {import("@minecraft/server").Vector3} boxCornerB 
     * @param {import("@minecraft/server").Vector3} location 
     * @returns {boolean}
     */
    isLocationInBox(boxCornerA, boxCornerB, location) {
        for (const axis of ['x', 'y', 'z']) {
            const min = Math.min(boxCornerA[axis], boxCornerB[axis])
            const max = Math.max(boxCornerA[axis], boxCornerB[axis])
            if (location[axis] < min || location[axis] > max) return false
        }
        return true
    },

    /**
     * Get min and max bounds of a space
     * @template {VectorAny} T
     * @param {T} spaceCornerA 
     * @param {T} spaceCornerB 
     * @returns {import("./jsDocInterfaces").MinMaxInterface<T>}}
     */
    getSpaceBounds(spaceCornerA, spaceCornerB) {
        const min = {}
        const max = {}

        for (const axis of vector.vectorAxes) {
            const hasA = Object.hasOwn(spaceCornerA, axis)
            const hasB = Object.hasOwn(spaceCornerB, axis)
            if (hasA !== hasB) return undefined // Vectors are different
            if (hasA === true) {
                min[axis] = Math.min(spaceCornerA[axis], spaceCornerB[axis])
                max[axis] = Math.max(spaceCornerA[axis], spaceCornerB[axis])
            }
        }

        return { min, max }
    },

    /**
     * Get size values of a space on every axis.
     * @param {VectorAny} spaceCornerA 
     * @param {VectorAny} spaceCornerB 
     * @returns {VectorAny}
     */
    getSpaceSize(spaceCornerA, spaceCornerB) {
        const result = {}
        for (const axis of vector.vectorAxes) {
            const hasA = Object.hasOwn(spaceCornerA, axis)
            const hasB = Object.hasOwn(spaceCornerB, axis)
            if (hasA !== hasB) return undefined // Vectors are different
            if (hasA == true) {
                result[axis] = Math.abs(spaceCornerA[axis] - spaceCornerB[axis]) + 1
            }
        }
        return result
    },

    /**
     * Get space's volume (in blocks)
     * @param {VectorAny} vector 
     */
    getVolume(vector) {
        let result = 1
        for (const axis in vector) result *= vector[axis]
        return Math.abs(result)
    },

    /**
     * Returns the nearest player to the given player within the given distance.
     * @param {Player} self - The player relative to whom the nearest player is searched.
     * @param {number} [limitDistance=Infinity] - Maximum distance (in blocks). Defaults to Infinity (unlimited).
     * @returns {Player | undefined} - The nearest player within limitDistance, or undefined.
     */
    getNearestPlayer(self, limitDistance = Infinity) {
        if (!(self instanceof Player)) {
            console.warn("space.getNearestPlayer: self must be a Player object!")
            return undefined
        }

        if (typeof limitDistance !== 'number' || limitDistance < 0) {
            console.warn("space.getNearestPlayer: limitDistance must be a non-negative number!")
            return undefined
        }

        const allPlayers = Array.from(world.getPlayers())
        if (allPlayers.length <= 1) {
            return undefined // No other players
        }

        let nearestPlayer = undefined
        let nearestDistanceSquared = Infinity

        const selfLocation = self.location
        const limitDistanceSquared = limitDistance * limitDistance // Squared for comparison

        for (const player of allPlayers) {
            if (player === self) continue

            const loc = player.location
            const dx = loc.x - selfLocation.x
            const dy = loc.y - selfLocation.y
            const dz = loc.z - selfLocation.z

            const distanceSquared = dx * dx + dy * dy + dz * dz

            // Skip players outside the limit
            if (distanceSquared > limitDistanceSquared) continue

            // Look for the minimum distance
            if (distanceSquared < nearestDistanceSquared) {
                nearestDistanceSquared = distanceSquared
                nearestPlayer = player
            }
        }

        return nearestPlayer
    },

    /**
     * Returns an array of players within the given radius from the given player.
     * @param {Player} self - The player relative to whom the search is performed.
     * @param {number} radius - Search radius in blocks.
     * @param {boolean} [includeSelf=false] - Whether to include the player itself in the result.
     * @returns {Player[]} - Array of players within the radius.
     */
    getPlayersInRadius(self, radius, includeSelf = false) {
        if (!(self instanceof Player)) {
            console.warn("space.getPlayersInRadius: self must be a Player object!")
            return []
        }

        if (typeof radius !== 'number' || radius <= 0) {
            console.warn("space.getPlayersInRadius: radius must be a positive number!")
            return []
        }

        const playersInRadius = []
        const allPlayers = Array.from(world.getPlayers())

        const selfLocation = self.location
        const radiusSquared = radius * radius // Squared radius for optimization

        for (const player of allPlayers) {
            if (player === self && includeSelf === false) {
                continue // Do not include the player itself
            }

            const playerLocation = player.location
            const dx = playerLocation.x - selfLocation.x
            const dy = playerLocation.y - selfLocation.y
            const dz = playerLocation.z - selfLocation.z

            const distanceSquared = dx * dx + dy * dy + dz * dz

            if (distanceSquared <= radiusSquared) {
                playersInRadius.push(player)
            }
        }

        return playersInRadius
    }
}