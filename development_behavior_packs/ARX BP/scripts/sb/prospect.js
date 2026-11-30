import { Block, Dimension, world } from "@minecraft/server"
import { obj2str } from "../arxLib/converters"
import { sleep } from "../arxLib/time"
import { vector } from "../arxLib/3d"

/**
 * @typedef ProspectorFindOptions
 * @prop {(block: Block) => boolean} find - the prospector's target
 * @prop {'*' | '+'} [rays] - rays directions to find. 8 dirs by default
 * @prop {number} [step] - default step length
 * @prop {number} [minDistance]
 */

/**
 * Prspector. It is commonly used to analyse seed
 */
class Prospector {
    /** @type {Record<string, import("@minecraft/server").VectorXZ>} */
    static raysPresets = {
        '+': [[0, 1], [1, 0], [0, -1], [-1, 0]],
        '*': [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]]
    }
    static circleLength = Math.PI * 2
    static api = {
        /**
         * @param {Dimension} dimension
         * @param {import("@minecraft/server").Vector3} from 
         * @param {ProspectorFindOptions} find 
         */
        prospect: async (dimension, from, find) => {
            while (true) {
                let currentPosition = {}

                if (dimension.isChunkLoaded()) {}
            }
        },

        private: {
            summonRay: () => {
                this
            }
        }
    }
    static Ray = class {
        constructor(dimension, startingPosition, directionXZ, step) {
            this.id = Date.now() + '-' + Prospector.Ray.numOfRaysCreated++
            this.currentPosition = startingPosition
        }

        static numOfRaysCreated = 0

        getPosition() {}

        kill() {}

        async prospectPosition() {}
    }
}

/**
 * Creates a tickingarea and validates it
 * @param {Dimension} d 
 * @param {import("@minecraft/server").Vector3 | import("@minecraft/server").Vector2} pos1
 * @param {import("@minecraft/server").Vector3 | import("@minecraft/server").Vector2} pos2
 * @param {string} name 
 * @param {boolean} [force=false]
 */
export async function validateTickingAreaLoading(d, pos1, pos2, name, force = false) {
    pos1.y ??= 0
    pos2.y ??= 0

    const areas = world.tickingAreaManager.getAllTickingAreas().map(area => area.identifier)
    if (areas.includes(name)) {
        if (force) {
            world.tickingAreaManager.removeTickingArea(name)
        } else {
            console.warn(`validateTickingAreaLoading: cannot create tickingarea ${name} because it already exists`)
            return undefined
        }
    }

    await world.tickingAreaManager.createTickingArea(name, { dimension: d, from: pos1, to: pos2 })
}