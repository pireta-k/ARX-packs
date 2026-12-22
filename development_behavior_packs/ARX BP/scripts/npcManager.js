import { Entity, system, world } from "@minecraft/server"
import { sleep } from "./arxLib/time"
import { vector } from "./arxLib/3d"
import { Chat } from "./chat"
import { gDP, sDP } from "./arxLib/dp"

/*====================================
Dynamic NPC Manager (DNPCM)
Manages Dynamic NPCs behaviour. 
One of the most complex arx systems.
====================================*/

const defaultTimeout = 30 // Seconds
const baitListeningTickSpeed = 2 // Ticks
const dPPrefix = 'NPCManager:'

/** A head of a sequence
 * @typedef {Object} SequenceHead
 * @property {String} [id] - unique id. Sets automatically as sequence key in sequences obj
 * @property {String} [baitBlockId] - an Id of needed bait block
 * @property {String[]} [canBeAppliedOn] - an array of entity typeIDs that a sequence can be applied to
 * @property {LightPostMap} [lightPostMap] - A map of lightposts. Creates automatically
 */

/** An element of a sequence body
 * @typedef {SequenceArrayElementGoTo | 
 * SequenceArrayElementWait | 
 * SequenceArrayElementPlayAnimation | 
 * SequenceArrayElementMerge | 
 * SequenceArrayElementCycle | 
 * SequenceArrayElementLightPost | 
 * SequenceArrayElementJumpToLightPost | 
 * SequenceArrayElementTransit | 
 * SequenceArrayElementFork | 
 * SequenceArrayElementSay | 
 * SequenceArrayElementExpectChatMessage | 
 * SequenceArrayElementSetLocalName |
 * SequenceArrayElementSubsequence} SequenceArrayElement
 */

/** Goto
 * Go to a desired location
 * @typedef {Object} SequenceArrayElementGoTo
 * @property {"goto"} type
 * @property {import("@minecraft/server").Vector3} location
 */

/** Wait
 * Wait in ticks or seconds.
 * @typedef {Object} SequenceArrayElementWait
 * @property {"wait"} type
 * @property {Number} [ticks]
 * @property {Number} [seconds]
 */

/** Animation
 * Play animation
 * @typedef {Object} SequenceArrayElementPlayAnimation
 * @property {"playAnimation"} type
 * @property {String} animationId
 */

/**
 * Merge
 * Makes all inner steps fire immediately (in parallel), not one after another.
 * End depends on mode: 'awaitAll' waits for the slowest branch, 'race' ends when the
 * very first branch finishes (the rest are aborted and will not continue), 'awaitOnlyAt0Position'
 * waits only for branch #0 (the first element of `sequence`).
 * Branches that are not finished by the time merge ends are aborted — they stop and never continue.
 * Branches' own paths live in the shared per-entity thread table (survive /reload); reload re-launches
 * a branch from its saved path (deep resume inside containers is each container's own restore job).
 * @typedef {Object} SequenceArrayElementMerge
 * @property {"merge"} type
 * @property {'awaitAll' | 'race' | 'awaitOnlyAt0Position'} [mode='awaitAll'] - how merge decides it is over and which unfinished branches to kill
 * @property {SequenceArrayElement[]} sequence - branch elements, all launched simultaneously
 */

/** 
 * Cycle
 * Make inner steps to run in cycle. Intended to use with merge (a NPC goes in circles and waits when you'll give her food)
 * @typedef {Object} SequenceArrayElementCycle
 * @property {"cycle"} type
 * @property {SequenceArrayElement[]} sequence
 * @property {Number} [repeatTimes] - Number of repetitions. If not specified, runs infinitely.
 */

/**
 * TO-DO Fork
 * Decision. Two doors. Or three? Don't mind.
 * Allows you to choose between given ForkElement. 
 * After one was chosen, all other cannot be chosen.
 * @typedef {Object} SequenceArrayElementFork
 * @property {"fork"} type
 * @property {ForkElement[]} elements
 */

/**
 * TO-DO Fork element
 * Element that uses in SequenceArrayElementFork
 * @typedef {Object} ForkElement
 * @property {SequenceArrayElement[]} trigger - If trigger sequence finishes, counts as the chosen option.
 * @property {SequenceArrayElement[]} then - Then, will occur something. Maybe even SequenceArrayElementTransit
 */

/**
 * Say
 * Send a message to local chat
 * @typedef {Object} SequenceArrayElementSay
 * @property {"say"} type
 * @property {String} key - Localization key
 * @property {MessageType} [messageType='local'] - Local if not specified
 * @property {Boolean} [sayRawKey=false]
 */

/**
 * ExpectChatMessage
 * Waits to hear something
 * @typedef {Object} SequenceArrayElementExpectChatMessage
 * @property {"expectChatMessage"} type
 * @property {String} [text] - Listen for a certain text
 * @property {ExpectChatMessageMode} [mode] - Does the desired text have to match with a heard text exactly? 'includes' by default
 * @property {ExpectChatMessageMess} [isMessed] - Is messed
 * @property {MessageType[]} [messageType] - Type of a message. If defined, messageTypeExclude will be ignored
 * @property {MessageType[]} [messageTypeExclude] - Type of a message that are not OK. ['global' by default]
 */

/** @typedef { 'equal' | 'includes' | 'notEqual' | 'notIncludes' | 'any'} ExpectChatMessageMode*/ // Any means that text does not matter at all
/** @typedef {'any' | 'clear' | 'messed'} ExpectChatMessageMess*/
/** @typedef {'local' | 'global' | 'shout' | 'whisper' | 'action'} MessageType*/

/**
 * SetLocalName. Takes a localization key
 * @typedef {Object} SequenceArrayElementSetLocalName
 * @property {"setLocalName"} type
 * @property {String} [localizationKey]
 */

/**
 * Subsequence. An embedded array of sequence steps
 * @typedef {Object} SequenceArrayElementSubsequence
 * @property {"subsequence"} type
 * @property {Boolean} [await=true] - If true (default), the current thread waits for the subsequence to finish before continuing. If false, the subsequence runs on a separate thread in parallel and the current thread keeps going immediately. Either way, the parent sequence waits for all active threads to settle before it is cleaned up.
 * @property {SequenceArrayElement[]} sequence
 */

/**
 * Execute
 * Runs a provided synchronous function as a sequence step, inline with the rest of the sequence
 * @typedef {Object} SequenceArrayElementExecute
 * @property {"execute"} type
 * @property {(e: Entity, element: Element) => void} run - synchronous function. Return value is ignored; throwing marks the element as failed.
 */

/** Transit
 * Switches current sequence to a new one.
 * Kills all threads on a current sequence
 * @typedef {Object} SequenceArrayElementTransit
 * @property {"transit"} type
 * @property {String} sequenceId
 * @property {String} [lightPost]
 */

/**
 * LightPost
 * Does nothing by itself. Works as a marker. Can be jumped on with transit or jumpToLightPost
 * @typedef {Object} SequenceArrayElementLightPost
 * @property {"lightPost"} type
 * @property {String} name
 */

/** JumpToLightPost
 * Jumps to a certain lightPost of a current sequence
 * @typedef {Object} SequenceArrayElementJumpToLightPost
 * @property {"jumpToLightPost"} type
 * @property {String} name
 */

/** A head and a body
 * @typedef {Object} SequenceObject
 * @property {SequenceHead} head
 * @property {SequenceArrayElement[]} body
 */

/** 
 * [] - this path points at the whole sequence body. It is the one and only root path.
 * [3] - this path points at third element at zero depth (starting from 0, not 1).
 * [2, 4, 1] - this path points at 2nd element of the main sequence, 4th in it, then 1st in it. 
 * @typedef {Number[]} PathArray 
 */
/** @typedef {PathArray[]} ThreadTable */

/** All the sequences
 * @type {Record<String, SequenceObject>}
 */
const sequences = {
    eve_test: {
        head: {
            baitBlockId: 'arx:bait_eve',
            canBeAppliedOn: ['arx:eve']
        },
        body: [
            {
                type: 'subsequence', // Initialize
                sequence: [
                    { type: "setLocalName", localizationKey: 'eve.name' },
                    { type: "say", key: 'chat.eve.hello' },
                ]
            },
            { type: 'lightPost', name: 'start' },
            { type: "goto", location: { x: 0, y: -60, z: 0 } },
            {
                type: 'subsequence',
                await: false,
                sequence: [
                    { type: "wait", seconds: 1 },
                    { type: "say", key: 'What are we doing, exactly?', sayRawKey: true },
                    { type: "wait", seconds: 1.5 },
                    { type: "say", key: 'Am I a laboratory rat?', sayRawKey: true },
                ]
            },
            {
                type: "subsequence",
                sequence: [
                    { type: "goto", location: { x: 5, y: -60, z: 5 } },
                    { type: "playAnimation", animationId: "animation.killing_time.b" },
                    { type: "wait", ticks: 80 },
                    {
                        type: "subsequence",
                        sequence: [
                            { type: "say", key: 'Give me a code: 12343', sayRawKey: true },
                            { type: "expectChatMessage", mode: "includes", text: '12343', isMessed: "any" },
                            { type: "wait", seconds: 1 },
                            { type: "say", key: 'Thanks', sayRawKey: true },
                        ]
                    },
                ]
            },
            { type: "goto", location: { x: -5, y: -60, z: 5 } },
            { type: "goto", location: { x: -5, y: -60, z: -5 } },
            { type: "goto", location: { x: 5, y: -60, z: -5 } },
            { type: 'lightPost', name: 'finish' },
            { type: "goto", location: { x: 0, y: -60, z: 0 } },
            { type: "playAnimation", animationId: "animation.killing_time.c" },
            // { type: 'transit', sequenceId: 'eve_test2' },
            {
                type: 'cycle',
                repeatTimes: 3,
                sequence: [
                    { type: "wait", seconds: 2 },
                    { type: "say", key: 'Hmmm...', sayRawKey: true },
                ]
            },
            // { type: 'jumpToLightPost', name: 'start' },
            { type: "say", key: 'That\'s all', sayRawKey: true }
        ]
    },

    eve_test2: {
        head: {
            baitBlockId: 'arx:bait_eve',
            canBeAppliedOn: ['arx:eve']
        },
        body: [
            { type: "say", key: 'I\'ve started eve_test2', sayRawKey: true },
            { type: "goto", location: { x: 0, y: -60, z: 0 } },
            { type: "say", messageType: 'action', key: "Yawn", sayRawKey: true },
            { type: 'wait', seconds: 1 },
            { type: "say", key: "Mmmmh... I'm tired", sayRawKey: true },
        ]
    },

    // === Test: transit with a lightPost (should jump straight to "middle" and skip the start) ===
    transit_lp_test: {
        head: {
            baitBlockId: 'arx:bait_eve',
            canBeAppliedOn: ['arx:eve']
        },
        body: [
            { type: "say", key: 'transit_lp_test: starting, will now transit to target at lightPost "middle"', sayRawKey: true },
            { type: "wait", seconds: 1 },
            { type: 'transit', sequenceId: 'transit_lp_target', lightPost: 'middle' }
        ]
    },

    transit_lp_target: {
        head: {
            baitBlockId: 'arx:bait_eve',
            canBeAppliedOn: ['arx:eve']
        },
        body: [
            { type: "say", key: 'YOU SHOULD NOT HEAR THIS (this is the very start of the target sequence)', sayRawKey: true },
            { type: "wait", seconds: 1 },
            { type: 'lightPost', name: 'middle' },
            { type: "say", key: 'SUCCESS: transit jumped straight to lightPost "middle"!', sayRawKey: true },
            { type: "wait", seconds: 1 },
            { type: "say", key: 'End of transit_lp_target', sayRawKey: true }
        ]
    },

    eve_crash_test: {
        head: {
            baitBlockId: 'arx:bait_eve',
            canBeAppliedOn: ['arx:eve']
        },
        body: [
            { type: "say", sayRawKey: true, messageType: 'local', key: "Start" },

            // awaitAll: both branches start together; the merge waits the SLOWEST (branch0's 1s wait)
            {
                type: "merge", mode: 'awaitOnlyAt0Position', sequence: [

                    {
                        type: "subsequence",
                        sequence: [
                            { type: 'expectChatMessage', text: 'abc', isMessed: 'clear', mode: 'equal' },
                            { type: "say", sayRawKey: true, messageType: 'local', key: "Finally. Thanks" },
                        ]
                    },
                    {
                        type: "subsequence",
                        sequence: [
                            {
                                type: 'cycle',
                                sequence: [
                                    { type: 'expectChatMessage', isMessed: 'clear', text: 'abc', mode: 'notEqual' },
                                    { type: "say", sayRawKey: true, key: "No" },
                                ]
                            }
                        ]
                    },
                    {
                        type: "subsequence",
                        sequence: [
                            {
                                type: 'cycle',
                                sequence: [
                                    { type: 'expectChatMessage', isMessed: 'messed' },
                                    { type: "say", sayRawKey: true, messageType: 'shout', key: "Don't hear ya" },
                                ]
                            }
                        ]
                    }
                ]
            },
            { type: "say", sayRawKey: true, messageType: 'local', key: "End" },
        ]
    },

    eve_speech: {
        head: {
            canBeAppliedOn: ['arx:eve']
        },
        body: [
            { type: "say", key: 'I\'ve started eve_speech', sayRawKey: true },
            { type: "wait", seconds: 1 },
            { type: "say", key: 'Blah blah', sayRawKey: true },
            { type: "wait", seconds: 1 },
            { type: "say", key: 'Tung tung sahoor', sayRawKey: true }
        ]
    },
}

/**
 * @typedef {Object} ElementDeclaration
 * @property {function(Element): Promise<SequenceElementResponce>} run
 * @property {Boolean} [isContainer=false]
 * @property {'always' | 'never' | 'auto'} [isAsync='auto']
 */
/**
 * @type {Record<String, ElementDeclaration>}
 */
const elementsRegistry = {
    subsequence: {
        run: async (element) => {
            const parentPathArray = element.path.pathArray
            const threadTable = element.path.sequence.threadTable

            // Ищем все пути в ThreadTable, которые находятся внутри этой подпоследовательности
            const childPaths = threadTable.getChildPathsFor(parentPathArray)

            if (childPaths.length > 0) {
                // Restore child thread
                const fromStep = childPaths[0][parentPathArray.length]

                if (element.object.await === false) {
                    new Thread(element.path).run(fromStep)
                } else {
                    await new Thread(element.path).run(fromStep)
                }
            } else {
                // Usual launch
                if (element.object.await === false) {
                    new Thread(element.path).run(0)
                } else {
                    await new Thread(element.path).run(0)
                }
            }
        },
        isSubsequence: true,

    },
    cycle: {
        run: async (element) => {
            const e = element.path.sequence.entity
            const seqElement = element.object
            const repeatTimes = seqElement.repeatTimes
            const isInfinite = repeatTimes === undefined || repeatTimes === null

            // Unique cycle counter DP name
            const cycleKey = `${dPPrefix}cycleCounter_${element.path.pathArray.join('_')}`

            // Get current iteration
            let currentIteration = e.gDP(cycleKey, 0)

            while (isInfinite || currentIteration < repeatTimes) {
                const parentPathArray = element.path.pathArray
                const threadTable = element.path.sequence.threadTable
                const childPaths = threadTable.getChildPathsFor(parentPathArray)

                let fromStep = 0
                if (childPaths.length > 0) {
                    // Restore
                    fromStep = childPaths[0][parentPathArray.length]
                }

                // Run child sequence
                const thread = new Thread(element.path)
                const threadResponse = await thread.run(fromStep)

                // If a thread was interrrupted
                if (threadResponse === 'finishThread' || threadResponse === 'doNotClearSequenceData') {
                    if (threadResponse === 'finishThread' && !thread.preserveProgress) e.sDP(cycleKey, undefined) // Clear counter
                    return threadResponse
                }

                // Increment counter
                currentIteration++
                e.sDP(cycleKey, currentIteration)
            }

            // End
            e.sDP(cycleKey, undefined)
            return 'success'
        },
        isContainer: true
    },
    merge: {
        run: async (element) => {
            const seq = element.path.sequence
            const threadTable = seq.threadTable
            const parentPathArray = element.path.pathArray
            const seqElement = element.object
            const branches = seqElement.sequence
            const mode = seqElement.mode ?? 'awaitAll'
            const stateKey = `${dPPrefix}merge_${parentPathArray.join('_')}`

            // Persist branch status as well as child paths so leaf steps can be resumed after reload.
            const savedBranchStates = gDP(seq.entity, stateKey)
            const restoredChildPaths = threadTable.getChildPathsFor(parentPathArray)
            let branchStates = savedBranchStates
            if (!Array.isArray(branchStates) || branchStates.length !== branches.length) {
                branchStates = branches.map((_, i) => restoredChildPaths.some(path => path[parentPathArray.length] === i) ? 'running' : 'pending')
                sDP(seq.entity, stateKey, branchStates)
            }
            const hasCompletedBranch = mode === 'race'
                ? branchStates.some(state => state === 'complete')
                : mode === 'awaitOnlyAt0Position' && branchStates[0] === 'complete'
            const activeBranchIndexes = hasCompletedBranch
                ? []
                : branches.map((_, i) => i).filter(i => branchStates[i] !== 'complete')
            let mergeIsActive = true

            // Fire each unfinished branch once. ThreadTable saves the current leaf step too.
            const branchThreads = activeBranchIndexes.map(i => {
                branchStates[i] = 'running'
                threadTable.addPath([...parentPathArray, i])
                sDP(seq.entity, stateKey, branchStates)
                const thread = new Thread(new Path(seq, parentPathArray))
                const execution = thread.run(i, true).then(response => {
                    if (mergeIsActive && response !== 'doNotClearSequenceData'
                        && NPCManager.isSequenceRunCurrent(seq.entity, seq.runToken)) {
                        branchStates[i] = 'complete'
                        sDP(seq.entity, stateKey, branchStates)
                    }
                    if (response !== 'doNotClearSequenceData' && mergeIsActive
                        && NPCManager.isSequenceRunCurrent(seq.entity, seq.runToken)) {
                        threadTable.removePath([...parentPathArray, i], true)
                    }
                    return response
                })
                return { i, thread, execution }
            })

            const awaitBranches = () => {
                const executions = branchThreads.map(b => b.execution)
                if (executions.length === 0) return Promise.resolve()
                switch (mode) {
                    case 'awaitAll': {
                        return Promise.all(executions)
                    }
                    case 'race': {
                        // End as soon as the very first branch finishes.
                        return hasCompletedBranch ? Promise.resolve() : Promise.race(executions)
                    }
                    case 'awaitOnlyAt0Position': {
                        const first = branchThreads.find(b => b.i === 0)
                        return first ? first.execution : Promise.resolve()
                    }
                    default: {
                        console.warn(`Element merge at path ${element.path.toString()} in sequence ${seq.id}: unknown mode "${mode}", falling back to awaitAll.`)
                        return Promise.all(executions)
                    }
                }
            }

            try {
                await awaitBranches()
            } catch (error) {
                mergeIsActive = false
                for (const { thread } of branchThreads) thread.abort()
                throw error
            } finally {
                mergeIsActive = false
                const isRunCurrent = NPCManager.isSequenceRunCurrent(seq.entity, seq.runToken)
                const isRunActive = NPCManager.isEntityProcessing(seq.entity)
                if (isRunActive) {
                    const winnerIndex = mode === 'race'
                        ? branchStates.findIndex(state => state === 'complete')
                        : 0
                    for (const branch of branchThreads) {
                        const shouldAbort = mode === 'race' && branch.i !== winnerIndex
                            || mode === 'awaitOnlyAt0Position' && branch.i !== 0
                        if (shouldAbort) branch.thread.abort()
                    }
                    for (const thread of [...seq.activeThreads]) {
                        const path = thread.currentPath ?? thread.path.pathArray
                        const branchIndex = path[parentPathArray.length]
                        const belongsToMerge = parentPathArray.every((value, index) => path[index] === value)
                        const shouldKeepBranch = mode === 'awaitOnlyAt0Position' && branchIndex === 0
                        if (belongsToMerge && path.length > parentPathArray.length && !shouldKeepBranch) thread.abort()
                    }
                    for (const childPath of threadTable.getChildPathsFor(parentPathArray)) {
                        const branchIndex = childPath[parentPathArray.length]
                        const preserveBranchPath = mode === 'awaitOnlyAt0Position' && branchIndex !== 0
                        if (!preserveBranchPath) threadTable.removePath(childPath, true)
                    }
                    if (isRunActive && (branchStates.every(state => state === 'complete')
                        || mode === 'race' && branchStates.some(state => state === 'complete'))) {
                        sDP(seq.entity, stateKey, undefined)
                    }
                    else if (isRunActive) sDP(seq.entity, stateKey, branchStates)
                }
            }

            return NPCManager.isSequenceRunCurrent(seq.entity, seq.runToken) ? 'success' : 'doNotClearSequenceData'
        },
        isContainer: true
    },
    goto: {
        run: async (element) => {
            const e = element.path.sequence.entity

            e.triggerEvent('arx:add_bait_sensor')
            const resolvedLocation = NPCManager.addOffset(e, element.object.location)

            /**
             * Resolves with 'reached' when the entity got to the bait block (or was teleported there on timeout),
             * or 'invalid' when the entity stopped existing while we were waiting
             * @type {Promise<'reached' | 'invalid'>}
             */
            const result = await new Promise(resolve => {
                const b = e.dimension.getBlock(resolvedLocation)
                if (!b) {
                    console.warn(`Cannot create a block object while processing a sequence (id: ${NPCManager.getSequenceId(e)}, path ${element.path.toString()}). The entity was teleported to desired location instead of classic navigation`)
                    e.teleport(resolvedLocation)
                    resolve('reached')
                    return
                }
                b.setType(element.path.sequence.baitBlockId)

                let secondsElapsed = 0
                let isCancelled = false
                element.cancelPromise?.then(() => { isCancelled = true })
                const intervalId = system.runInterval(() => {
                    if (isCancelled || !NPCManager.isEntityProcessing(e) || !e.isValid) {
                        system.clearRun(intervalId)
                        // The entity is gone (or its chunk is unloading), so the bait block must not be left in the world
                        try { b.setType('minecraft:air') } catch { /* Chunk may be unloaded, bait block cleanup is best-effort */ }
                        NPCManager.log(`§cGoto element§f: Entity became invalid while waiting for bait to be reached`)
                        resolve('invalid')
                        return
                    }
                    if (secondsElapsed > defaultTimeout) {
                        system.clearRun(intervalId)
                        try { b.setType('minecraft:air') } catch { /* Chunk may be unloaded, bait block cleanup is best-effort */ }
                        e.teleport(resolvedLocation) // Teleport entity to the desired location
                        NPCManager.log(`§aGoto element§f: Timeout, entity was teleported`)
                        resolve('reached')
                        return
                    }
                    if (e.getTags().includes('bait_reached')) {
                        e.removeTag('bait_reached')
                        b.setType('air')
                        system.clearRun(intervalId)
                        resolve('reached')
                        return
                    }
                    secondsElapsed += 0.05 * baitListeningTickSpeed
                }, baitListeningTickSpeed)
            })

            // If the entity stopped existing, the sequence cannot continue - kill the thread
            if (result === 'invalid' && (isCancelled || !NPCManager.isEntityProcessing(e))) return 'doNotClearSequenceData'
            return result === 'invalid' ? 'finishThread' : 'success'
        }
    },
    wait: {
        run: async (element) => {
            const ticks = Math.round(element.object.ticks ?? element.object.seconds * 20)
            if (!ticks || typeof ticks !== 'number' || ticks < 0) {
                console.error(`NPCSequence: Wait element ${element.path.toString()} on seq ${element.path.sequence.id}: invalid (ticks | seconds) value provided`)
            } else {
                await sleep(ticks)
            }
            return 'success'
        }
    },
    playAnimation: {
        async run(element) {
            element.path.sequence.entity.playAnimation(element.object.animationId)
            return 'success'
        }
    },
    execute: {
        run(element) {
            const seqElement = element.object
            const e = element.path.sequence.entity
            const fn = seqElement.run
            if (typeof fn !== 'function') {
                console.error(`Execute element at path ${element.path.toString()} in sequence ${element.path.sequence.id}: 'run' is not a function`)
                return 'fail'
            }
            try {
                // Synchronous only — no Promise/fire-and-forget branch by design (see typedef note).
                fn(e, element)
            } catch (err) {
                console.error(`Execute element at path ${element.path.toString()} in sequence ${element.path.sequence.id} threw: ${err && err.stack ? err.stack : err}`)
                return 'fail'
            }
            return 'success'
        }
    },
    expectChatMessage: {
        async run(element) {

            const seqElement = element.object
            const e = element.path.sequence.entity
            let currentResolve
            let isCancelled = false

            try {
                await new Promise((resolve, reject) => {
                    currentResolve = result => {
                        if (result?.cancelled) isCancelled = true
                        resolve(result)
                    }
                    /** @type {ChatListenerOptions} */
                    const options = {
                        text: seqElement.text,
                        mode: seqElement.mode ?? 'includes',
                        isMessed: seqElement.isMessed ?? 'any',
                        messageType: seqElement.messageType,
                        messageTypeExclude: seqElement.messageTypeExclude ?? ['global']
                    }
                    NPCManager.registerChatListener(e, options, currentResolve, element.path.pathArray) // Register chat listener and wait for it to be resolved
                })
            } catch (error) {
                console.error(`An error occoured in expectChatMessage: ${error.stack}${error}`)
            } finally {
                if (currentResolve) NPCManager.unregisterChatListener(e, currentResolve)
            }
            return isCancelled ? 'finishThread' : 'success'
        }
    },
    say: {
        async run(element) {
            const seqElement = element.object
            const e = element.path.sequence.entity

            if (!seqElement.key) console.warn('Trying to run Say element without key')
            if (seqElement.sayRawKey === true) { // Just a text message
                new Chat.Message(e, seqElement.key, { type: seqElement.messageType }).send()
            } else { // Localization key message
                new Chat.Message(e, seqElement.key, { type: seqElement.messageType, contentIsLocalizationKey: true }).send()
            }
            return 'success'
        }
    },
    setLocalName: {
        async run(element) {
            element.path.sequence.entity.sDP('localizationName', element.object.localizationKey)
            return 'success'
        }
    },
    transit: {
        async run(element) {
            const seqElement = element.object
            const e = element.path.sequence.entity

            if (!(seqElement.sequenceId in sequences)) {
                console.error(`Trying to transit to a non-existent sequence ${seqElement.sequenceId} from seq ${element.path.sequence.id}`)
                return 'fail'
            }

            // If a lightPost was requested, resolve it to a path inside the target sequence
            // so the new sequence can start exactly there instead of from its beginning
            let startPath
            if (seqElement.lightPost) {
                startPath = sequences[seqElement.sequenceId].head.lightPostMap?.get(seqElement.lightPost)
                if (!startPath) {
                    console.error(`Trying to transit to a non-existent lightPost "${seqElement.lightPost}" in sequence ${seqElement.sequenceId} (from seq ${element.path.sequence.id})`)
                    return 'fail'
                }
            }

            // Hand control to the target sequence and wait for it to finish, so the current
            // sequence does not clear the shared (per-entity) thread table mid-run
            await NPCManager.runSequence(e, seqElement.sequenceId, { allowOverride: true, startPath })
            // Finish this thread: the override replaces this sequence, so there is nothing more to do here
            return 'finishThread'
        }
    },
    lightPost: {
        async run() { } // Do nothing
    },
    jumpToLightPost: { // Bad realization!!!
        async run(element) {
            const seqElement = element.object
            const pathArrayToJumpTo = element.path.sequence.lightPostMap.get(seqElement.name)

            if (!pathArrayToJumpTo) {
                console.warn(`Lightpost with name ${seqElement.name}, requred by element jumpToLightPost at path ${element.path.toString()} do not exist on sequence ${element.path.sequence.id}`)
                return 'fail'
            }
            const pathToJumpTo = new Path(element.path.sequence, pathArrayToJumpTo)

            await new Thread(pathToJumpTo.getParentPath()).run(pathToJumpTo.getHeader())
            return 'finishThread'
        }
    }
}

/**
 * A path in a sequence. 
 */
class Path {
    #cachedElement

    /**
     * @param {NPCSequence} seqInstance
     * @param {PathArray} pathArray
     */
    constructor(seqInstance, pathArray) {
        /** @type {PathArray} */
        this.pathArray = pathArray
        this.sequence = seqInstance
        this.isRoot = pathArray?.length === 0 // Path is an empty array
        this.depth = pathArray?.length // e.g. pathArray [8] === depth 1

        this.isValid = this.#isValid() ? true : false

        NPCManager.log(`Path with array ${pathArray} was initialised for sequence ${seqInstance.id}`)
    }

    /** @returns {Boolean} */
    #isValid() {
        let result = true
        if (!Array.isArray(this.pathArray)) result = false
        if (!this.#exists()) result = false

        return result
    }

    /**
     * Does this path exists in the sequence?
     * @returns {boolean}
     */
    #exists() {
        if (this.isRoot) return true

        for (const { path } of walkSequence(this.sequence.body)) {
            if (arePathArraysEqual(path, this.pathArray)) return true
        }
        return false
    }

    /** 
     * Is the element first on its level?
     * @returns {Boolean} 
     */
    isFirst() {
        return this.getHeader() === 0
    }

    /** 
     * Is the element last on its level?
     * @returns {Boolean}
     */
    isLast() {
        return this.getNextPathOnTheSameLevel() === null
    }

    /**
     * Get the top index for this path. For path [1, 9, 2, 42] it is 42
     * @returns {number}
     */
    getHeader() {
        return this.pathArray.at(-1)
    }

    /**
     * Get a parent path. For path [4, 2, 10] parent path is [4, 2]
     * @returns {Path | null}
     */
    getParentPath() {
        if (this.isRoot) return null
        return new Path(this.sequence, this.pathArray.toSpliced(-1, 1))
    }

    /**
     * Get a next path (e.g. current is [0, 1, 5], the next will be [0, 1, 6] if it exists. If not, null will be returned)
     * @returns {Path | null}
     */
    getNextPathOnTheSameLevel() {
        const newPath = new Path(this.sequence, this.pathArray.with(-1, this.getHeader() + 1))

        if (newPath.isValid) return newPath
        return null
    }

    /** @returns {Path | null} */
    getDeeperPath() {
        const allow = this.getElement().isSubsequence
        if (!allow) return null
        return new Path(this.sequence, [...this.pathArray, 0])
    }

    /**
     * Get an element at this path
     * @returns {Element}
     */
    getElement() {
        if (!this.#cachedElement) {
            const element = new Element(this)
            this.#cachedElement = element
            return element
        } else return this.#cachedElement
    }

    /**
     * Get a convenient for a human string
     */
    toString() {
        if (this.isRoot) return 'ROOT'
        return `[${this.pathArray.join(', ')}]`
    }
}

/** @typedef {'finishThread' | 'success' | 'fail' } SequenceElementResponce */

/**
 * Single element of a sequence
 */
class Element {
    /**
     * @param {Path} path 
     */
    constructor(path) {
        // Check
        this.isValid = true
        if (!(path instanceof Path) || !path?.isValid) {
            console.warn(`Trying to create an Element with an invalid Path (Class = ${path?.constructor?.name}, path validness = ${path?.isValid} path?.pathArray = ${path?.pathArray})`)
            this.isValid = false
            return
        }

        this.path = path

        /** An object of a sequence at the specified path */
        this.object = this.#getObject()

        // Requires Object
        this.isSubsequence = this.#isSubsequence()

        NPCManager.log(`New Element got for Path ${path.toString()}`)
    }

    /**
     * Returns new Element that is inside this one. 
     * If this one is not a container, return null
     * @returns {Element | null}
     */
    dive() {
        if (!this.isSubsequence) return null
        return new Element(this.path.getDeeperPath())
    }

    #isSubsequence() {
        if (!this.object) return false
        const subsequenceTypes = ['subsequence', 'cycle', 'merge']
        return subsequenceTypes.includes(this.object.type)
    }

    /**
     * Get SequenceArrayElement
     * @returns {SequenceArrayElement | null}
     */
    #getObject() {
        let resultObject = null

        // If we're getting a root object. It's also sorta container
        if (this.path.isRoot) {
            resultObject = {
                type: 'subsequence',
                sequence: this.path.sequence.body
            }
        }

        // Walk sequence
        else {
            for (const { path, element } of walkSequence(this.path.sequence.body)) {
                if (arePathArraysEqual(path, this.path.pathArray)) {
                    resultObject = element
                    break
                }
            }
        }

        if (this.#isObjectValid(resultObject)) {
            return resultObject
        } else {
            console.warn(`Object for Element in seq ${this.path.sequence.id}, path ${this.path.toString()} is not valid`)
            this.isValid = false
            return null
        }
    }

    /**
     * Is Element's object valid?
     * @param {SequenceArrayElement} sequenceObject 
     * @returns {boolean}
     */
    #isObjectValid(sequenceObject) {
        return (typeof sequenceObject === 'object' && sequenceObject.type in elementsRegistry)
    }

    /**
     * Execute the element and wait for its end
     * @returns {SequenceElementResponce}
     */
    async execute() {
        /** @type {SequenceElementResponce} */
        NPCManager.log(`§eElement§f: EXECUTING ${this.object.type} on path ${this.path.toString()}`)
        let response = 'fail'
        try {
            response = await elementsRegistry[this.object.type].run(this)
        }
        catch (error) {
            console.error(`Cannot execute an element at path ${this.path?.pathArray}, sequence ${this.path?.sequence}, type ${this.object?.type}: \n${error}${error.stack}`)
        }
        NPCManager.log(`§eElement§f: FINISHED ${this.object.type} on path ${this.path.toString()}`)
        return response
    }
}

/** @typedef {Record<PathArray, ThreadResponceData>} ThreadResponce */
/**
 * @typedef {Object} ThreadResponceData
 * @property {'success' | 'fail'} status
 * @property {Boolean} [clearSequenceData=true]
 */

/**
 * A thread. 
 * Has only one step.
 * Creates from path
 */
class Thread {

    /**
     * @param {Path} path
     */
    constructor(path) {
        this.isValid = true

        // Check
        {
            if (!path.isValid) {
                console.warn('Trying to create a thread instance with an invalid Path')
                this.isValid = false
                return
            }
        }

        // Initialize
        this.isAborted = false
        this.path = path
        this.currentPath = undefined
        this.cancelPromise = new Promise(resolve => { this.cancel = resolve })

        NPCManager.log(`A thread created for path ${path.toString()}, seq ${path.sequence.id}`)
    }

    /**
     * Forcefully stops the thread. 
     * It will finish its current step, but won't execute the next ones.
     */
    abort(preserveProgress = false) {
        if (this.isAborted) return
        this.isAborted = true
        this.preserveProgress = preserveProgress
        this.cancel()

        if (this.currentPath) {
            if (!preserveProgress) {
                for (const childPath of this.path.sequence.threadTable.getChildPathsFor(this.currentPath)) {
                    this.path.sequence.threadTable.removePath(childPath, true)
                }
                this.path.sequence.threadTable.removePath(this.currentPath, true)
            }
            NPCManager.cancelChatListeners(this.path.sequence.entity, this.currentPath)
        }
        this.currentElement?.childThread?.abort(preserveProgress)
        NPCManager.log(`Thread <${this.path.pathArray}> was aborted`)
    }

    /**
     * Run the thread and wait for its end
     * @param {number} [fromStep=0]
     * @param {boolean} [stopAfterCurrentStep=false]
     * @returns {Promise<ThreadResponce>}
     */
    run(fromStep = 0, stopAfterCurrentStep = false) {
        // Keep a reference to the current execution, so it can be awaited later
        // (e.g. by runSequence before clearing the sequence data)
        this.currentExecution = this.#run(fromStep, stopAfterCurrentStep)
        return this.currentExecution
    }

    /**
     * Thread execution body
     * @param {number} [fromStep=0]
     * @param {boolean} [stopAfterCurrentStep=false]
     * @returns {Promise<ThreadResponce>}
     */
    async #run(fromStep = 0, stopAfterCurrentStep = false) {
        NPCManager.log(`A thread RUNNED for sequence ${this.path.sequence.id}, path ${this.path.toString()}, from step ${fromStep}`)
        const e = this.path.sequence.entity

        // Thread is not valid
        if (!this.isValid) {
            console.warn(`Cannot RUN an invalid thread`)
            return
        }

        // Check, if an entity is valid
        if (!e || !e.isValid) {
            console.warn('Entity is invalid or is not loaded, stopping sequence')
            NPCManager.removeEntity(e)
            NPCManager.unregisterChatListener(e)
            return 'doNotClearSequenceData'
        }
        // Check, if an entity is in an unloaded chunk
        if (!e.dimension.isChunkLoaded(e.location)) {
            NPCManager.Freeze.freeze(e)
            return 'doNotClearSequenceData'
        }
        // Check, if the entity is in loading list
        if (!NPCManager.isEntityProcessing(e) && !this.isAborted) {
            console.warn(`Thread ${this.path.sequence.id} on path ${this.path.toString()} started, but the entity is not in the active Entities list.`)
            return 'doNotClearSequenceData'
        }

        this.path.sequence.activeThreads.push(this)

        /** @type {Path} */
        let pathToElement = new Path(this.path.sequence, [...this.path.pathArray, fromStep])
        this.currentPath = pathToElement.pathArray
        // A restored merge branch is started directly at its saved branch path. Keep it
        // bounded to that one element just like a branch launched by merge.run.
        stopAfterCurrentStep = stopAfterCurrentStep || this.path.getElement().object?.type === 'merge'
        /** @type {Element} */
        let element
        /** @type {Promise<SequenceElementResponce>} */
        let response

        this.path.sequence.threadTable.addPath(pathToElement.pathArray)

        try {
            while (true) {
                // Stop execution if the thread was aborted externally (e.g., by merge)
                if (this.isAborted) {
                    NPCManager.log(`Thread ${this.path.pathArray} execution stopped due to abort`)
                    break
                }

                // Get element
                element = new Element(pathToElement)
                element.cancelPromise = this.cancelPromise
                this.currentElement = element

                // Run element
                const execution = element.execute().then(value => ({ value }))
                const result = await Promise.race([
                    execution,
                    this.cancelPromise.then(() => ({ cancelled: true }))
                ])
                if (result.cancelled) {
                    if (!this.preserveProgress && this.currentPath) {
                        for (const childPath of this.path.sequence.threadTable.getChildPathsFor(this.currentPath)) {
                            this.path.sequence.threadTable.removePath(childPath, true)
                        }
                        this.path.sequence.threadTable.removePath(this.currentPath, true)
                    }
                    return this.preserveProgress ? 'doNotClearSequenceData' : 'finishThread'
                }
                response = result.value
                if (this.isAborted) return 'finishThread'
                if (!NPCManager.isSequenceRunCurrent(e, this.path.sequence.runToken)) {
                    return 'doNotClearSequenceData'
                }

                // Process responce
                if (response === 'fail') console.warn(`An sequence ${this.path.sequence.id} element on path ${pathToElement.pathArray} has reported a failure`)
                else if (response === 'finishThread') {
                    NPCManager.log(`Thread ${this.path.toString()} of sequence ${this.path.sequence.id} FINISHED by flag "finishThread"`)
                    // Best-effort: the path may already be gone from the shared per-entity hub
                    // (e.g. a `transit` hand-off reset it), which is a legitimate teardown.
                    this.path.sequence.threadTable.removePath(pathToElement.pathArray, true)
                    this.path.sequence.activeThreads = this.path.sequence.activeThreads.filter(thread => thread !== this)
                    return 'finishThread'
                }

                if (pathToElement.isLast()) { // Last element
                    NPCManager.log(`Thread ${this.path.toString()} of sequence ${this.path.sequence.id} FINISHED by last element`)
                    this.path.sequence.threadTable.removePath(pathToElement.pathArray)
                    this.path.sequence.activeThreads = this.path.sequence.activeThreads.filter(thread => thread !== this)
                    return 'success'
                }
                else { // Not last
                    if (stopAfterCurrentStep) {
                        this.path.sequence.threadTable.removePath(pathToElement.pathArray, true)
                        return 'success'
                    }
                    const nextPath = pathToElement.getNextPathOnTheSameLevel()
                    this.path.sequence.threadTable.replacePathWith(pathToElement.pathArray, nextPath.pathArray)
                    pathToElement = nextPath
                    this.currentPath = pathToElement.pathArray
                }
            }
        }
        catch (err) {
            console.error(`An error occured while processing the main cycle of a thread: ${err}${err.stack}`)
        }
        finally {
            this.path.sequence.activeThreads = this.path.sequence.activeThreads.filter(thread => thread !== this)
        }
    }
}

/**
 * A class that represents an action sequence for an NPC
 */
class NPCSequence {

    /** @param {SequenceObject} sequence; @param {Entity} entity  */
    constructor(sequence, entity) {
        // Check sequence
        if (typeof sequence !== 'object' || !sequence.head || !sequence.body || !entity) {
            console.error('Trying to initialize an incorrect sequnence')
            return
        }

        // Assign properties
        this.id = sequence.head.id
        this.numOfRootSteps = sequence.body.length
        this.entity = entity
        this.baitBlockId = sequence.head.baitBlockId
        this.canBeAppliedOn = sequence.head.canBeAppliedOn
        this.lightPostMap = sequence.head.lightPostMap
        this.threadTable = NPCManager.ThreadTable.get(entity)

        this.body = sequence.body
        this.activeThreads = []

        NPCManager.log(`New NPCSequence ${this.id} initialized on Entity ${entity.typeId}`)
    }

    /**
     * === The main function of this class ===
     * Runs a sequence from a last-saved ?? start step(s)
     * @returns {Promise<'doNotClearSequenceData' | 'success'>} The sentinel is returned when the saved
     * sequence data must be kept (e.g. the entity was frozen or is no longer valid), so the caller
     * (runSequence) skips clearing it and can restore the sequence later.
     */
    async start() {
        const e = this.entity
        const threadTable = NPCManager.ThreadTable.get(e)

        // Get only root threads
        const independentPathArrays = threadTable.getIndependentPathArrays()

        // == Threads launch ===
        const results = await Promise.all(
            independentPathArrays.map(pathArray => new Thread(new Path(this, pathArray).getParentPath()).run(pathArray.at(-1)))
        )

        // If any thread asked to keep the saved sequence data (the entity was frozen in an unloaded
        // chunk, or is no longer valid / not in the active list), propagate the flag and do NOT clear
        // the data here either — otherwise the sequence could never be restored later
        // (e.g. by Freeze.unfreeze -> restoreSequence).
        if (results.includes('doNotClearSequenceData')) {
            return 'doNotClearSequenceData'
        }

        // Every ROOT thread settled normally. Do NOT clear the sequence data here: await:false
        // sub-threads may still be running, and clearing now would unregister their chat listeners,
        // drop them from the active list and reset the thread table mid-flight (which would hang
        // expectChatMessage forever and abort any nested threads). runSequence's finally awaits ALL
        // active threads and then performs the single authoritative clear.
        return 'success'
    }
}

export class NPCManager {

    // === Chat listeners ===

    /**
     * @typedef ChatListener
     * @property {ChatListenerOptions} options
     * @property {Function} resolve
     * @property {PathArray} [pathArray]
     */
    /** @type {Map<Entity.id, ChatListener[]>} */
    static chatListeners = new Map()
    static runSessions = new Map()
    static nextRunToken = 1
    /**
     * @typedef ChatListenerOptions
     * @property {String} text
     * @property {ExpectChatMessageMode} mode
     * @property {ExpectChatMessageMess} isMessed
     * @property {MessageType[]} [messageType] - An array of message types that are OK
     * @property {MessageType[]} [messageTypeExclude] - An array of message types that are not OK. ['global' by default]
     */

    /**
     * Add a listener to chatListeners
     * @param {Entity} e 
     * @param {ChatListenerOptions} options
     * @param {Function} resolve 
     */
    static registerChatListener(e, options, resolve, pathArray) {
        // console.warn(`Chat listener has beed added for ${e.typeId}`)
        // Create an empty listeners array if it don't exist
        if (!this.chatListeners.has(e.id)) {
            this.chatListeners.set(e.id, [])
        }

        // Add a new listener
        const existingListeners = this.chatListeners.get(e.id)
        existingListeners.push({
            options: options,
            resolve: resolve,
            pathArray
        })
    }
    /**
     * Remove chat listener
     * @param {Entity} e 
     * @param {Function} [resolve] - Unique resolve "button" for a current listener. Removes all listeners if not specified
     */
    static unregisterChatListener(e, resolve) {
        // console.warn(`Chat listener has beed removed for ${e.typeId}`)
        const listeners = this.chatListeners.get(e.id)
        if (!listeners) return

        if (resolve) {
            const index = listeners.findIndex(listener => listener.resolve === resolve)
            if (index !== -1) {
                listeners.splice(index, 1)
            }
        } else {
            for (const listener of listeners) {
                try { listener.resolve({ cancelled: true }) } catch { /* listener may already be settled */ }
            }
            this.chatListeners.delete(e.id)
            return
        }

        // No listeners left
        if (listeners.length === 0) {
            this.chatListeners.delete(e.id)
        }
    }
    /**
     * Cancels listeners at or below a sequence path without affecting unrelated branches.
     * @param {Entity} e
     * @param {PathArray} pathPrefix
     */
    static cancelChatListeners(e, pathPrefix) {
        const listeners = this.chatListeners.get(e.id)
        if (!listeners) return
        const remainingListeners = []
        for (const listener of listeners) {
            const matchesPath = listener.pathArray
                && pathPrefix.length <= listener.pathArray.length
                && pathPrefix.every((value, index) => value === listener.pathArray[index])
            if (!matchesPath) {
                remainingListeners.push(listener)
                continue
            }
            try { listener.resolve({ cancelled: true }) } catch { /* listener may already be settled */ }
        }
        if (remainingListeners.length === 0) this.chatListeners.delete(e.id)
        else this.chatListeners.set(e.id, remainingListeners)
    }

    /**
     * Handles an Arx chat message and resolves matching listeners.
     * @param {Entity} listenerEntity
     * @param {Chat.Message} message
     * @param {string} inputText
     * @param {boolean} isClear
     * @returns {boolean}
     */
    static processChatTrigger(listenerEntity, message, inputText, isClear) {
        // console.warn(`Chat was processed for ${listenerEntity.typeId}`)
        /** @type { ChatListener[] } */
        const listeners = this.chatListeners.get(listenerEntity.id)
        if (!listeners) return false // Entity doesn't have chat listeners

        for (let i = listeners.length - 1; i >= 0; i--) {
            const listener = listeners[i]
            // === Check options ===
            // Check content
            let allowByContent = false
            {
                if (!listener.options.text) allowByContent = true
                else {
                    switch (listener.options.mode) {
                        case 'equal':
                            if (inputText == listener.options.text) allowByContent = true
                            break

                        case 'notEqual':
                            if (inputText != listener.options.text) allowByContent = true
                            break

                        case 'includes':
                            if (inputText.includes(listener.options.text)) allowByContent = true
                            break

                        case 'notIncludes':
                            if (!inputText.includes(listener.options.text)) allowByContent = true
                            break

                        case 'any':
                            allowByContent = true
                            break

                        default:
                            console.warn(`processChatTrigger: desired text provided, but a mode is incorrect: ${listener.options.mode}`)
                    }
                }
            }

            // Check mess
            let allowByMess = false
            {
                switch (listener.options.isMessed) {
                    case "any":
                    case undefined:
                        allowByMess = true
                        break

                    case "clear":
                        if (isClear) allowByMess = true
                        break

                    case "messed":
                        if (!isClear) allowByMess = true
                        break

                    default:
                        console.warn(`processChatTrigger: unexpected isMessed value (${listener.options.isMessed}). Consider as 'any'.`)
                        allowByMess = true
                        break
                }
            }

            // Check type
            let allowByType = false
            {
                if ((listener.options.messageType?.length ?? 0) > 0) { // Analyze only messageType
                    if (listener.options.messageType.includes(message.type)) allowByType = true
                } else { // Analyze only messageTypeExclude
                    if (!listener.options.messageTypeExclude.includes(message.type)) allowByType = true
                }
            }

            if (allowByContent && allowByMess && allowByType) {
                listener.resolve({
                    heardText: inputText,
                    sourceName: message.sourceName,
                })
            }
        }
    }


    // Entities that are processing now
    static activeEntities = []
    /**
     * Add an entity to processing list
     * @param {Entity} e 
     */
    static addEntity(e) {
        if (this.isEntityProcessing(e)) {
            console.warn(`Can't add the entity to active entities: it is already added`)
            return false
        }
        else this.activeEntities.push(e.id)
    }
    /**
     * Remove Entites from processing list
     * @param {Entity} e 
     * @returns {Boolean} Was the entity in the list before?
     */
    static removeEntity(e) {
        if (this.isEntityProcessing(e)) {
            this.activeEntities = this.activeEntities.filter(id => id !== e.id)
            // console.warn('An entity was removed from active entities')
            return true
        }
        return false
    }
    /**
     * Is the entity listed in activeEntities?
     * @param {Entity} e 
     */
    static isEntityProcessing(e) { return e ? this.activeEntities.includes(e.id) : false }

    /** Checks that an asynchronous task still belongs to the current sequence run. */
    static isSequenceRunCurrent(e, runToken) {
        if (!e || !e.isValid || runToken === undefined) return false
        const session = this.runSessions.get(e.id)
        return session?.token === runToken && session.active && this.isEntityProcessing(e)
    }

    /** Suspends temporary sequence work while leaving its dynamic-property checkpoints intact. */
    static suspendSequenceRun(e) {
        if (!e) return
        const session = this.runSessions.get(e.id)
        this.removeEntity(e)
        this.unregisterChatListener(e)
        if (session?.sequence) {
            for (const thread of [...session.sequence.activeThreads]) thread.abort(true)
            session.sequence.activeThreads.length = 0
        }
        this.runSessions.delete(e.id)
    }

    // Any direct interactions with DPs are PROHIBITED! Use only functions below.
    /** 
     * Sets sequence Id to an entity
     * @param {Entity} e 
     * @param {Number} step  
     */
    static assingSequenceId(e, id) { return e.sDP(dPPrefix + 'sequenceId', id) }
    /** 
     * Clears entity's sequence and all sequence-related data
     * @param {Entity} e 
     * @returns {boolean} - Did an entity have any sequence?
     */
    static clearSequence(e) {
        let hasCurrentSeq
        if (e) {
            const session = this.runSessions.get(e.id)
            if (session) {
                session.active = false
                for (const thread of [...session.sequence.activeThreads]) thread.abort()
            }
            this.runSessions.delete(e.id)
        }
        if (e && e.isValid) {
            // Current seq
            hasCurrentSeq = this.hasSequence(e)

            NPCManager.assingSequenceId(e, undefined)

            NPCManager.ThreadTable.get(e).reset()

            // Clear cycle data
            const cycleCounterPrefix = dPPrefix + 'cycleCounter'
            const mergeStatePrefix = dPPrefix + 'merge_'
            e.getDynamicPropertyIds().forEach(element => {
                if (element.startsWith(cycleCounterPrefix) || element.startsWith(mergeStatePrefix)) e.sDP(element, undefined)
            });
        }
        this.removeEntity(e)
        this.unregisterChatListener(e)
        return hasCurrentSeq
    }
    /** @param {Entity} e */
    static getSequenceId(e) { return e.gDP(dPPrefix + 'sequenceId') }
    /** 
     * Does the entity has a DNPCM sequence on it?
     * @param {Entity} e 
     */
    static hasSequence(e) { return NPCManager.getSequenceId(e) !== undefined }
    /**
     * Get a sequence instance that is registered on an entity right now
     * @param {Entity} e 
     * @returns {NPCSequence | undefined}
     */
    static getSequence(e) {
        const id = this.getSequenceId(e)
        if (id) {
            return new NPCSequence(sequences[id], e)
        }
        else return undefined
    }
    /**
     * @typedef RunSequenceOptions
     * @property {'auto' | 'clear'} [mode] - auto - start a sequence from last-saved step, clear - start from the beginning
     * @property {Boolean} [allowOverride] - allow override of an existing sequence
     * @property {PathArray} [startPath] - optional path (e.g. a lightPost) to start the sequence from. If provided, the sequence starts exactly here instead of from the beginning / last-saved position.
     */

    /**
     * MAIN INPUT for all the Arx NPC system
     * Runs ALL the sequence
     * @param {Entity} e 
     * @param {String} seqId - id of a sequence, e.g. eve_test
     * @param {RunSequenceOptions} [options]
     * @returns 
     */
    static async runSequence(e, seqId, options = { mode: 'auto', allowOverride: false }) {
        // Basic check
        if (!e || !(e instanceof Entity)) {
            console.error(`runSequence: Invalid entity provided`)
            return
        }
        if (!seqId || typeof seqId !== 'string') {
            console.error(`runSequence: Cannot launch a sequence, no id (or invalid id) provided`)
            return
        }
        // Do the provided sequence exists?
        if (!(seqId in sequences)) {
            console.error(`runSequence: Trying to run a non-existent sequence ${seqId}`)
            return
        }
        if (!options || typeof options !== 'object') options = { mode: 'auto', allowOverride: false }
        // Override check
        const currentSeqId = this.getSequenceId(e)
        if (currentSeqId) {
            if (currentSeqId === seqId) {
                if (!options.allowOverride && this.isEntityProcessing(e)) {
                    console.error(`runSequence: Sequence ${seqId} is already running on ${e.typeId}. Declined.`)
                    return
                }
                if (options.allowOverride) this.clearSequence(e)
            } else if (!options.allowOverride) {
                console.error(`runSequence: Trying to override existing sequence ${currentSeqId} with ${seqId} on ${e.typeId}. Declined.`)
                return
            } else this.clearSequence(e)
        }

        // Entity filter check (before assigning the id, so a failed check leaves no data behind)
        // Note: getSequence(e) can't be used here — it reads the id from the entity's DPs, which is not assigned yet
        const canBeAppliedOn = sequences[seqId].head?.canBeAppliedOn
        if (canBeAppliedOn && !canBeAppliedOn.includes(e.typeId)) {
            console.warn(`Trying to apply sequence ${seqId} to an inappropriate entity ${e.typeId}. Allowed: ${canBeAppliedOn.join(', ')}`)
            return
        }
        // Run
        this.assingSequenceId(e, seqId)
        // Get sequence instance
        const seq = this.getSequence(e)
        NPCManager.log(`Sequence ${seq.id} was started`)
        if (seq) {
            const runToken = this.nextRunToken++
            seq.runToken = runToken
            this.runSessions.set(e.id, { token: runToken, active: true, sequence: seq })
            this.addEntity(e)
            // If a specific start path (e.g. a lightPost) was requested, make the sequence
            // resume exactly there, overriding the beginning / last-saved position
            if (options.startPath) {
                NPCManager.ThreadTable.get(e).resetTo(options.startPath)
            }
            let responce
            try {
                responce = await seq.start()
            } catch (error) {
                console.error(`NPCManager - ${error.stack}${error}`)
            } finally {
                const session = this.runSessions.get(e.id)
                if (responce !== 'doNotClearSequenceData' && session?.token === runToken && session?.active) {
                    // Wait for ALL still-active threads to settle before clearing sequence data.
                    // await:false sub-threads keep running after the root threads finish, and a running
                    // thread can spawn more of them, so keep waiting until none are left.
                    // Note: we await currentExecution; calling thread.run() again would start a
                    // SECOND execution on top of the suspended one.
                    while (seq.activeThreads.length > 0) {
                        await Promise.all(seq.activeThreads.map(thread => thread.currentExecution))
                    }
                    if (this.isSequenceRunCurrent(e, runToken)) this.clearSequence(e)
                }
                else if (session?.token === runToken && !session.active) this.runSessions.delete(e.id)
            }
        }
        else console.error(`Cannot start sequence: Unexpected error occured`)
        NPCManager.log(`Sequence ${seq.id} finished`)
    }
    /**
     * Restore sequence processing (e.g. after reloading a world)
     * @param {Entity} e 
     */
    static async restoreSequence(e) {
        const currentSeqId = this.getSequenceId(e)
        if (!currentSeqId) {
            console.warn('restoreSequence: No sequence to restore')
            return
        }
        NPCManager.log(`§vrestoreSequence§f: Restored sequence ${currentSeqId} for entity ${e.typeId}`)
        // We don't have to await this
        this.runSequence(e, currentSeqId, { mode: 'auto' })
    }
    /**
     * Set an offset to an entity that will be included to any positional code
     * It can be used to coordinate entity's movement in location with known coordinates (location coords will be the offset then)
     * @param {Entity} e 
     * @param {import("@minecraft/server").Vector3} offset 
     */
    static setNavigationOffset(e, offset) {
        e.sDP(dPPrefix + 'offset', offset)
    }
    /**
     * Add entity's offset to a vector
     * @param {Entity} e 
     * @param {import("@minecraft/server").Vector3} vector3 
     * @returns {import("@minecraft/server").Vector3}
     */
    static addOffset(e, vector3) {
        const offset = e.gDP(dPPrefix + 'offset') ?? { x: 0, y: 0, z: 0 }
        return vector.sum(vector3, offset)
    }

    /**
     * Freezing an entity means removing it from active entities cuz it's not fully loaded. 
     * As an example, an entity can be loaded and valid, but entity's chunk is not loaded;
     * Then freezing will be applied
     */
    static Freeze = class {
        /**
         * Freeze an entity. It means that it stays in the world but is not completely loaded
         * @param {Entity} e 
         */
        static freeze(e) {
            if (this.getFreezeStatus(e)) return // Already freezed

            NPCManager.log(`Entity ${e.typeId} freezed`)
            NPCManager.suspendSequenceRun(e)
            const currentEntities = world.gDP(this.freezedEntitiesDp, [])
            currentEntities.push(e.id)
            world.sDP(this.freezedEntitiesDp, currentEntities)
        }
        static unfreeze(e) {
            if (!this.getFreezeStatus(e)) return // Isn't freezed

            NPCManager.log(`Entity ${e.typeId} unfreezed`)
            const currentEntities = world.gDP(this.freezedEntitiesDp, [])
            world.sDP(this.freezedEntitiesDp, currentEntities.filter(id => id !== e.id))
            NPCManager.restoreSequence(e)
        }
        static getFreezeStatus(e) {
            if (!e) return false
            NPCManager.log(`Got freeze status for ` + e.typeId)
            return (world.gDP(this.freezedEntitiesDp, []).includes(e.id))
        }
        static freezedEntitiesDp = dPPrefix + 'freezedEntities'
    }

    /**
     * A hub that keeps all the active threads. Saves to entity
     */
    static ThreadTable = class {

        /** @returns {ThreadTable} */
        static getNewThreadTable() {
            return [[0]]
        }

        static #map = new WeakMap()

        /**
         * Get a threadTable for an entity
         * @param {Entity} e 
         * @returns {InstanceType<NPCManager.ThreadTable>}
         */
        static get(e) {
            return this.#map.get(e) || this.#map.set(e, new NPCManager.ThreadTable(e)).get(e)
        }

        /** 
         * Load a threadTable from entity's DP
         * @returns {ThreadTable}
         */
        #load() {
            return this.e.gDP(dPPrefix + 'threadTable')
        }

        /** 
         * Save a threadTable to entity's DP
         * Executes automatically in threadTable's function after changing threadTable
         * @param {ThreadTable} threadTable
         */
        #save() {
            this.e.sDP(dPPrefix + 'threadTable', this.hub)
            return this
        }

        /** @param {Entity} e */
        constructor(e) {
            /** @type {Entity} */
            this.e = e
            /** @type {ThreadTable} */
            this.hub = this.#load() || NPCManager.ThreadTable.getNewThreadTable()
        }

        /**
         * Get an index of the provided path in entity's Threadtable. If path is not in hub, return undefined
         * @param {PathArray} pathArrayToCheck 
         * @returns {number | undefined}
         */
        #getIndexOfPath(pathArrayToCheck) {
            for (let i = 0; i < this.hub.length; i++) {
                if (arePathArraysEqual(this.hub[i], pathArrayToCheck)) return i
            }
            return undefined
        }

        /**
         * Replaces a step in a hub with a new one
         * @param {PathArray} pathArrayToReplace 
         * @param {PathArray} pathArrayToReplaceWith 
         * @returns {Boolean}
         */
        replacePathWith(pathArrayToReplace, pathArrayToReplaceWith) {
            const index = this.#getIndexOfPath(pathArrayToReplace)
            if (index === undefined) {
                console.warn(`Trying to replace a step ${pathArrayToReplace}, which is not yet saved to threadTable.`)
                return false
            }
            this.hub[index] = pathArrayToReplaceWith
            this.#save()
            NPCManager.log(`§dThreadTable§f: pathArray ${pathArrayToReplace} replaced with ${pathArrayToReplaceWith}`)
            return true
        }

        /**
         * Get only independent paths. Not child paths.
         * A path is independent if no other path in the hub is its strict prefix.
         * @returns {PathArray[]}
         */
        getIndependentPathArrays() {
            return this.hub.filter(path => {
                return !this.hub.some(otherPath => {
                    // otherPath must be strictly shorter to be a prefix
                    if (path.length <= otherPath.length) return false;
                    // Check if otherPath is a prefix of path
                    return path.slice(0, otherPath.length).every((val, i) => val === otherPath[i]);
                });
            });
        }

        /**
         * Get saved child paths to the provided path
         * @param {PathArray} pathArray 
         * @returns {PathArray[]}
         */
        getChildPathsFor(pathArray) {
            return this.hub.filter(path => {
                // Child path must be strictly longer than the parent path
                if (path.length <= pathArray.length) return false;
                // Check if path starts with pathArray
                return path.slice(0, pathArray.length).every((val, i) => val === pathArray[i]);
            });
        }

        /**
         * Adds a new step to threadTable
         * @param {PathArray} pathArray
         */
        addPath(pathArray) {
            if (this.#getIndexOfPath(pathArray) !== undefined) {
                // console.warn(`Trying to add to a hub a step that is already in hub - aborted.`)
                return this
            }
            this.hub.push(pathArray)
            this.#save()
            NPCManager.log(`§dThreadTable§f: new path ${pathArray} added`)
            return this
        }

        /**
         * Removes given step.
         * @param {PathArray} pathArray
         */
        removePath(pathArray, soft = false) {
            const index = this.#getIndexOfPath(pathArray)
            if (index === undefined) {
                if (!soft) console.warn(`§dThreadTable§f: Cannot remove a pathArray ${pathArray}`)
                return
            }
            this.hub.splice(index, 1)
            NPCManager.log(`§dThreadTable§f: path ${pathArray} removed`)
            this.#save()
        }

        /**
         * Clears stephub for an entity
         */
        reset() {
            this.hub = NPCManager.ThreadTable.getNewThreadTable()
            NPCManager.log(`§dThreadTable§f: resetted`)
            this.#save()
        }

        /**
         * Reset the thread table to a single starting path (e.g. a lightPost),
         * so the next start() resumes exactly there.
         * @param {PathArray} pathArray
         */
        resetTo(pathArray) {
            this.hub = [pathArray]
            this.#save()
            NPCManager.log(`§dThreadTable§f: resetted to path ${pathArray}`)
        }

        /**
         * Get a number of currently saved steps
         * @returns {Number}
         */
        getLength() {
            return this.hub.length
        }
    }

    /**
     * Send a message to log
     * @param {string} msg 
     */
    static log(msg) {
        const NPCManagerLogPrefix = `[§wNPCManager§f]: `

        if (gDP(world, 'enableDNPCMLog')) console.log(NPCManagerLogPrefix + msg)
    }
}

// An entity was loaded. Check for sequences
world.afterEvents.entityLoad.subscribe(async event => {
    const e = event.entity
    if (NPCManager.Freeze.getFreezeStatus(e)) NPCManager.Freeze.unfreeze(e)
    else if (NPCManager.hasSequence(e) && !NPCManager.isEntityProcessing(e)) {
        NPCManager.log(`§bafterEvents.entityLoad§f: An entity ${e.typeId} was loaded and it\'s sequence was restored`)
        NPCManager.restoreSequence(e)
    }
})

// Entity death or unloading (Does not trigger if an entity just leaves a loaded chuck)
world.beforeEvents.entityRemove.subscribe(async event => {
    const e = event.removedEntity
    // console.warn(`Unloaded ${e.typeId}`)
    NPCManager.suspendSequenceRun(e)

    NPCManager.log(`Entity ${e.typeId} was removed; its active sequence was suspended`)
})

// A code was initialized (fix sequence death on /reload)
system.run(() => {
    for (const d of world.getAllDimensions()) {
        for (const e of d.getEntities()) {
            if (NPCManager.hasSequence(e) && !NPCManager.isEntityProcessing(e) && !NPCManager.Freeze.getFreezeStatus(e)) {
                NPCManager.restoreSequence(e)

                NPCManager.log(`§vReload restoration§f: Entity's ${e.typeId} sequence was restored, apparently after /reload command`)
            }
        }
    }
})

/**
 * Recursively validates a sequence body (including nested sequence elements).
 * @param {SequenceArrayElement[]} body - The array of elements to validate
 * @param {string} pathDescription - A human-readable description of the current path
 * @param {string} sequenceId - The id of the sequence being validated
 * @returns {boolean} true if all elements are valid
 */
function validateSequenceBody(body, pathDescription, sequenceId) {
    if (!Array.isArray(body)) {
        console.warn(`[SequenceCheckWarning]: Body at ${pathDescription} in sequence ${sequenceId} is not an array`)
        return false
    }
    for (let i = 0; i < body.length; i++) {
        const element = body[i]
        const elementPath = `${pathDescription}[${i}]`
        if (typeof element !== 'object' || element === null) {
            console.warn(`[SequenceCheckWarning]: Invalid element at ${elementPath} in sequence ${sequenceId}`)
            return false
        }
        if (!(element.type in elementsRegistry)) {
            console.warn(`[SequenceCheckWarning]: Element type '${element.type}' at ${elementPath} in sequence ${sequenceId} is not registered in elementsRegistry`)
            return false
        }
        // Recurse into nested sequence elements (subsequence, cycle, merge)
        if (element.sequence !== undefined) {
            if (!validateSequenceBody(element.sequence, elementPath + '.sequence', sequenceId)) return false
        }
    }
    return true
}

/**
 * Checks, are the sequences OK.
 * Also adds some data to sequences
 */
function checkSequences() {
    function warn(text) {
        const seqWarnPrefix = `[§eSequenceCheckWarning§r]`
        console.warn(seqWarnPrefix + ': ' + text)
    }

    const sequencesEntries = Object.entries(sequences);
    for (const [key, seq] of sequencesEntries) {
        // Basic checks
        if (!('head' in seq)) {
            warn(`No head in ${key} sequence`)
            delete sequences[key]
            continue
        }
        if (!('body' in seq)) {
            warn(`No body in ${key} sequence`)
            delete sequences[key]
            continue
        }

        // Add ID
        seq.head.id = key

        // Head details
        if (!seq.head.baitBlockId && seq.body.filter(step => step.type === 'goto').length > 0) {
            warn(`Goto exist in ${key}, but there is no baitBlockId given`)
        }

        // Body details
        if (!Array.isArray(seq.body)) {
            warn(`Body is not an array in ${key}`)
            delete sequences[key]
            continue
        }

        // Recursively validate all elements of the body (including nested ones)
        if (!validateSequenceBody(seq.body, 'body', key)) {
            delete sequences[key]
            continue
        }

        // Create lightPostMap for this sequence
        seq.head.lightPostMap = createLightPostMap(seq);
    }
}
/** @typedef {Map<String, PathArray>} LightPostMap */
/**
 * @param {SequenceObject} sequenceObject 
 * @returns {LightPostMap}
 */
function createLightPostMap(sequenceObject) {
    /** @type {LightPostMap} */
    const map = new Map()

    for (const { path, element } of walkSequence(sequenceObject.body)) {
        if (element.type === 'lightPost' && element.name) {
            map.set(element.name, path);
        }
    }


    return map
}
checkSequences()

/**
 * Walk the sequence
 * @param {SequenceArrayElement[]} body - the sequence body
 * @param {PathArray} currentPath - for recursive calls. Never define this argument.
 * @yields {{path: PathArray, element: SequenceArrayElement }}
 */
function* walkSequence(body, currentPath = []) {
    for (let i = 0; i < body.length; i++) {
        const element = body[i]
        const path = [...currentPath, i]

        yield { path, element }

        if (element.sequence && Array.isArray(element.sequence)) {
            yield* walkSequence(element.sequence, path)
        }
    }
}

/**
 * Are the pathArrays equal?
 * @param {PathArray} pathArray1 
 * @param {PathArray} pathArray2 
 * @returns {boolean}
 */
function arePathArraysEqual(pathArray1, pathArray2) {
    return (pathArray1.length === pathArray2.length && pathArray1.every((val, i) => val === pathArray2[i]))
}