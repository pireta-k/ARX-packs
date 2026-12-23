import { Entity, system, TicksPerSecond, world } from "@minecraft/server"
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
 * SequenceArrayElementStop |
 * SequenceArrayElementFork |
 * SequenceArrayElementIf |
 * SequenceArrayElementChatChoice |
 * SequenceArrayElementSay |
 * SequenceArrayElementExpectChatMessage |
 * SequenceArrayElementSetLocalName |
 * SequenceArrayElementExecute |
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
 * Yields one tick between iterations so instantaneous bodies cannot starve the script scheduler.
 * @typedef {Object} SequenceArrayElementCycle
 * @property {"cycle"} type
 * @property {SequenceArrayElement[]} sequence
 * @property {Number} [repeatTimes] - Number of repetitions. If not specified, runs infinitely.
 */

/**
 * Fork
 * Runs every trigger concurrently. The first whole trigger to finish successfully wins.
 * Other triggers are cancelled and settled before the winner's `then` runs.
 * If all triggers are unsuccessful, returns fail and the parent continues.
 * Winner, phase and unfinished leaf paths survive reload. Empty arrays succeed immediately.
 * @typedef {Object} SequenceArrayElementFork
 * @property {"fork"} type
 * @property {ForkElement[]} elements - At least one trigger/then option.
 */

/**
 * One option of a fork element.
 * @typedef {Object} ForkElement
 * @property {SequenceArrayElement[]} trigger - Concurrent sequence; successful completion selects this option.
 * @property {SequenceArrayElement[]} then - Sequence run after this option wins.
 */

/**
 * If
 * Checks synchronous boolean predicates in declaration order and awaits only the first matching body.
 * The first entry is { if, then }, followed by zero or more { elseIf, then } entries
 * and an optional final { else: [...] } entry without a then property.
 * If every predicate is false and else is absent, succeeds without running a body and the parent continues.
 * Throws, Promises and non-boolean predicate results fail the element; they do not select else.
 * The selected branch and its progress survive reload/rejoin without evaluating predicates again.
 * A new visit, including the next cycle iteration, evaluates predicates again after normal cleanup.
 * @typedef {Object} SequenceArrayElementIf
 * @property {"if"} type
 * @property {(IfElementBranch | ElseIfElementBranch | ElseElementBranch)[]} elements
 */

/**
 * First conditional branch. Predicates should inspect state without changing it.
 * @typedef {Object} IfElementBranch
 * @property {(e: Entity, element: Element) => boolean} if - Synchronous predicate receiving the owning if element.
 * @property {SequenceArrayElement[]} then - Body to execute when the predicate returns true.
 */

/**
 * Additional conditional branch, evaluated only when all earlier predicates returned false.
 * @typedef {Object} ElseIfElementBranch
 * @property {(e: Entity, element: Element) => boolean} elseIf - Synchronous boolean predicate.
 * @property {SequenceArrayElement[]} then
 */

/**
 * Unconditional fallback, allowed only as the final entry after the first if branch.
 * @typedef {Object} ElseElementBranch
 * @property {SequenceArrayElement[]} else - Body to execute when every predicate returned false.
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
 * @property {ChatPreset} [chatPreset] - Shared bilingual phrases instead of text. Cannot be combined with text.
 * @property {ExpectChatMessageMode} [mode] - Raw text defaults to includes; a preset defaults to normalized whole-reply equal.
 * @property {ExpectChatMessageMess} [isMessed] - Is messed
 * @property {MessageType[]} [messageType] - Type of a message. If defined, messageTypeExclude will be ignored
 * @property {MessageType[]} [messageTypeExclude] - Type of a message that are not OK. ['global' by default]
 */

/** @typedef { 'equal' | 'includes' | 'notEqual' | 'notIncludes' | 'any'} ExpectChatMessageMode*/ // Any means that text does not matter at all
/** @typedef {'any' | 'clear' | 'messed'} ExpectChatMessageMess*/
/** @typedef {'local' | 'global' | 'shout' | 'whisper' | 'action'} MessageType*/
/** @typedef {keyof NPCManager.CHAT_PRESETS} ChatPreset */

/**
 * ChatChoice
 * Uses one listener to check each heard message against ordered expectChatMessage-like branches; first match wins.
 * An optional final { else: [...] } is a fallback, not a competing listener.
 * Without else, unmatched messages are ignored and the element keeps listening.
 * The selected body is awaited; messages received during a body are not queued or accepted by this element.
 * A selected body starts after delayTicks (default 20 ticks); timer bodies have no additional delay.
 * Messages during this thinking delay are ignored. Remaining loaded-world delay ticks survive reload/rejoin.
 * Selection and body progress survive reload/rejoin, including an unfinished fallback before retry.
 * Filters use the text actually heard by the NPC, not the speaker's unmodified original text.
 * Raw text comparison is case-sensitive and does not trim whitespace, like expectChatMessage.
 * Presets use shared bilingual phrases, normalized case/spacing/punctuation and whole-reply matching by default.
 * Clarity is configured in when.isMessed (or branch.isMessed for compatibility/else).
 * Channel filters and retry belong to each branch, including else; retry defaults to false.
 * Any audible speaker can answer; there is no speaker binding.
 * An optional inactivity timer counts only waiting ticks; unmatched messages do not reset it.
 * Matching then/else resets the timer; thinking/body execution pauses it. Timer bodies are awaited without thinking delay.
 * @typedef {Object} SequenceArrayElementChatChoice
 * @property {"chatChoice"} type
 * @property {number} [delayTicks=20] - Safe nonnegative integer ticks before each selected then/else body; zero disables it.
 * @property {ChatChoiceTimer} [timer] - Optional persisted inactivity timer.
 * @property {(ChatChoiceBranch | ChatChoiceElseBranch)[]} elements - At least one when/then; else may appear only last.
 */

/**
 * Inactivity response for chatChoice. After its body, choice resumes listening, not the parent sequence.
 * Its first firing is durable across reload/rejoin. A nonrepeating timer remains disabled even after branch retries.
 * Messages during the timer body are not queued; unloaded time is not counted.
 * @typedef {Object} ChatChoiceTimer
 * @property {number} delay - Positive safe integer number of waiting ticks before firing.
 * @property {boolean} [repeat=false] - Start another full inactivity interval after a successful timer body.
 * @property {SequenceArrayElement[]} elements - Sequential body to execute when inactivity reaches delay.
 */

/**
 * An ordered answer branch, using the existing comparison modes without changing expectChatMessage.
 * @typedef {Object} ChatChoiceBranch
 * @property {ChatChoiceWhen} when
 * @property {ExpectChatMessageMess} [isMessed='any'] - Compatibility fallback when when.isMessed is not specified.
 * @property {MessageType[]} [messageType] - Explicit message type allowlist for this branch.
 * @property {MessageType[]} [messageTypeExclude=['global']] - Excluded message types when messageType is absent.
 * @property {boolean} [retry=false] - After a successful body, listen for another answer instead of continuing the parent.
 * @property {SequenceArrayElement[]} then
 */

/**
 * Fallback answer branch. It has no text matcher and is considered only after all conditional branches fail.
 * Its filters still apply to the heard message.
 * @typedef {Object} ChatChoiceElseBranch
 * @property {SequenceArrayElement[]} else
 * @property {ExpectChatMessageMess} [isMessed='any']
 * @property {MessageType[]} [messageType]
 * @property {MessageType[]} [messageTypeExclude=['global']]
 * @property {boolean} [retry=false]
 */

/**
 * Text alternatives for one heard message. This follows expectChatMessage matching;
 * the default mode is includes. Positive modes match any alternative;
 * notEqual/notIncludes require every alternative to be absent. Any ignores text.
 * @typedef {Object} ChatChoiceWhen
 * @property {string | string[]} [text] - Optional like expectChatMessage; absent or empty text accepts any content. Arrays test alternatives.
 * @property {ChatPreset} [chatPreset] - Shared phrases instead of text. Cannot be combined with text.
 * @property {ExpectChatMessageMode} [mode] - Raw text defaults to includes; presets default to equal. Preset includes modes match whole phrases, never word fragments.
 * @property {ExpectChatMessageMess} [isMessed='any'] - Required clarity, like expectChatMessage. Overrides branch.isMessed when specified.
 */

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
 * Jumps to a sibling lightPost in the same sequential body. Crossing container boundaries
 * is rejected; transit with a lightPost can replace the whole sequence instead.
 * @typedef {Object} SequenceArrayElementJumpToLightPost
 * @property {"jumpToLightPost"} type
 * @property {String} name
 */

/**
 * Stop
 * Permanently ends the current sequence on this NPC, including every parallel and detached thread.
 * Cancels chat/navigation waits and clears saved progress; reload/rejoin will not resume this sequence.
 * Does not stop sequences running on other entities. Takes no additional properties.
 * @typedef {Object} SequenceArrayElementStop
 * @property {"stop"} type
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
            { type: 'setLocalName', localizationKey: 'eve.name' },
            { type: 'say', key: 'chat.eve.hello' },
            { type: 'wait', seconds: 1 },
            { type: 'say', key: 'Do you want to hug me?', sayRawKey: true },
            {
                type: 'chatChoice',
                delayTicks: 20,
                timer: {
                    delay: TicksPerSecond * 15,
                    repeat: true,
                    elements: [
                        { type: 'say', key: 'Can I hug you?', sayRawKey: true },
                    ]
                },
                elements: [
                    {
                        when: { chatPreset: 'yes' },
                        then: [
                            { type: 'say', key: 'Then let\'s go!', sayRawKey: true },
                            { type: 'execute', run: e => { sDP(e, 'hug', 1) } }
                        ]
                    },
                    {
                        when: { chatPreset: 'no' },
                        then: [
                            { type: 'say', key: 'Hmph~!', sayRawKey: true },
                            { type: 'execute', run: e => { sDP(e, 'hug', 0) } }
                        ]
                    },

                    {
                        when: { isMessed: 'messed' },
                        then: [{ type: 'say', key: 'Don\'t hear ya', sayRawKey: true, messageType: 'shout' }],
                        retry: true
                    },
                    {
                        when: {
                            chatPreset: 'repeat'
                        },
                        then: [
                            { type: 'say', key: 'I say, do you want me to hug you or no?', sayRawKey: true },
                        ],
                        retry: true
                    },
                    {
                        else: [
                            { type: 'say', key: 'What?', sayRawKey: true },
                        ],
                        retry: true
                    }
                ]
            },

            { type: 'wait', ticks: 20 },

            {
                type: 'if',
                elements: [
                    {
                        if: e => !!gDP(e, 'hug'),
                        then: [{ type: "say", key: 'This was kinda cute', sayRawKey: true }]
                    },
                    {
                        else: [{ type: "say", key: 'You\'re weird', sayRawKey: true }]
                    }
                ]
            },
            { type: 'say', key: 'That\'s all', sayRawKey: true },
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
}

/**
 * @typedef {Object} ElementDeclaration
 * @property {function(Element): Promise<SequenceElementResponce>} run
 * @property {Boolean} [isContainer=false]
 * @property {'always' | 'never' | 'auto'} [isAsync='auto']
 * @property {(when: ChatChoiceWhen, text: string) => boolean} [matchesText] - Optional chatChoice matcher.
 * @property {(branch: Object, requiredKeys: string[], messageTypes: string[]) => boolean} [validateBranchOptions] - Optional chatChoice branch validation.
 */
/**
 * @type {Record<String, ElementDeclaration>}
 */
const elementsRegistry = {
    stop: {
        /** Cancels and clears only the owning run, never a replacement sequence on the same entity.
         * @param {Element} element - The stop element being executed.
         * @returns {SequenceElementResponce}
         */
        run(element) {
            const seq = element.path.sequence
            if (NPCManager.isSequenceRunCurrent(seq.entity, seq.runToken)) NPCManager.clearSequence(seq.entity)
            return 'finishThread'
        }
    },
    subsequence: {
        /** Runs or restores a child sequence and propagates its outcome inside fork branches. */
        run: async (element) => {
            const parentPathArray = element.path.pathArray
            const threadTable = element.path.sequence.threadTable

            // Find saved progress within this subsequence.
            const childPaths = threadTable.getChildPathsFor(parentPathArray)
            const fromStep = childPaths.length > 0 ? childPaths[0][parentPathArray.length] : 0
            const thread = new Thread(element.path)
            element.childThread = thread
            const execution = thread.run(fromStep)
            if (element.object.await === false) return
            const response = await execution
            if (thread.stopOnFailure || response === 'doNotClearSequenceData') return response
        },
        isSubsequence: true,

    },
    cycle: {
        /** Runs resumable iterations and yields between them to prevent instantaneous infinite loops. */
        run: async (element) => {
            const e = element.path.sequence.entity
            const seqElement = element.object
            const repeatTimes = seqElement.repeatTimes
            const isInfinite = repeatTimes === undefined || repeatTimes === null
            if (!isInfinite && (!Number.isInteger(repeatTimes) || repeatTimes < 0)) return 'fail'

            // Unique cycle counter DP name
            const cycleKey = `${dPPrefix}cycleCounter_${element.path.pathArray.join('_')}`

            // Get current iteration
            let currentIteration = e.gDP(cycleKey, 0)

            while (isInfinite || currentIteration < repeatTimes) {
                if (!NPCManager.isSequenceRunCurrent(e, element.path.sequence.runToken)
                    || element.ownerThread?.isAborted) return 'doNotClearSequenceData'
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
                element.childThread = thread
                const threadResponse = await thread.run(fromStep)

                if (!NPCManager.isSequenceRunCurrent(e, element.path.sequence.runToken)
                    || element.ownerThread?.isAborted) return 'doNotClearSequenceData'

                // If a thread was interrrupted
                if (threadResponse === 'finishThread' || threadResponse === 'doNotClearSequenceData'
                    || thread.stopOnFailure && threadResponse === 'fail') {
                    if (threadResponse === 'finishThread' && !thread.preserveProgress) e.sDP(cycleKey, undefined) // Clear counter
                    return threadResponse
                }

                // Increment counter
                currentIteration++
                e.sDP(cycleKey, currentIteration)
                if (isInfinite || currentIteration < repeatTimes) await sleep(1)
            }

            // End
            e.sDP(cycleKey, undefined)
            return 'success'
        },
        isContainer: true
    },
    if: {
        /** Selects an ordered branch once, restores its leaf progress, and settles descendants before cleanup. */
        run: async (element) => {
            const seq = element.path.sequence
            const entity = seq.entity
            const ifPath = element.path.pathArray
            const branches = element.object.elements
            const stateKey = `${dPPrefix}if_${ifPath.join('_')}`
            /** Checks ownership before predicates, child execution and checkpoint mutation. */
            const isActive = () => NPCManager.isSequenceRunCurrent(entity, seq.runToken)
                && !element.ownerThread?.isAborted
            /** Settles descendants, including detached subsequences, without affecting sibling containers. */
            const stopBranches = async (preserveProgress) => {
                const threads = seq.activeThreads.filter(thread => {
                    const path = thread.currentPath ?? thread.path.pathArray
                    return path.length > ifPath.length
                        && ifPath.every((value, index) => path[index] === value)
                })
                for (const thread of threads) thread.abort(preserveProgress)
                await Promise.all(threads.map(thread => thread.currentExecution))
            }
            if (!isActive()) return 'doNotClearSequenceData'
            let state = gDP(entity, stateKey)
            if (state !== undefined && (!state || !Object.prototype.hasOwnProperty.call(state, 'chosenBranch')
                || (state.chosenBranch !== null && (!Number.isInteger(state.chosenBranch)
                    || state.chosenBranch < 0 || state.chosenBranch >= branches.length))
                || !['then', 'complete'].includes(state.phase)
                || state.phase === 'then' && state.chosenBranch === null
                || state.phase === 'complete' && !['success', 'fail', 'finishThread'].includes(state.result))) {
                console.error(`NPCManager: Invalid if checkpoint at path ${ifPath} in sequence ${seq.id}`)
                return 'doNotClearSequenceData'
            }

            try {
                if (state === undefined) {
                    let chosenBranch = null
                    for (let index = 0; index < branches.length; index++) {
                        if (!isActive()) return 'doNotClearSequenceData'
                        const branch = branches[index]
                        if (Object.prototype.hasOwnProperty.call(branch, 'else')) {
                            chosenBranch = index
                            break
                        }
                        const predicate = index === 0 ? branch.if : branch.elseIf
                        const matches = predicate(entity, element)
                        if (typeof matches !== 'boolean') {
                            // Observe rejected Promises without awaiting or accepting asynchronous predicates.
                            if (matches && typeof matches.then === 'function') Promise.resolve(matches).catch(() => { })
                            throw new TypeError(`NPCManager: if predicate ${index} at path ${ifPath} must return a synchronous boolean`)
                        }
                        if (matches) {
                            chosenBranch = index
                            break
                        }
                    }
                    if (!isActive()) return 'doNotClearSequenceData'
                    state = chosenBranch === null
                        ? { chosenBranch: null, phase: 'complete', result: 'success' }
                        : { chosenBranch, phase: 'then' }
                    sDP(entity, stateKey, state)
                }
                if (state.phase === 'then') {
                    const rootPath = [...ifPath, state.chosenBranch]
                    const savedPaths = seq.threadTable.getChildPathsFor(rootPath)
                    const fromStep = savedPaths.length > 0 ? savedPaths[0][rootPath.length] : 0
                    const thread = new Thread(new Path(seq, rootPath))
                    element.childThread = thread
                    const response = await thread.run(fromStep)
                    if (!isActive() || response === 'doNotClearSequenceData') return 'doNotClearSequenceData'
                    state.phase = 'complete'
                    state.result = response
                    sDP(entity, stateKey, state)
                }
                await stopBranches(false)
                if (!isActive()) return 'doNotClearSequenceData'
                NPCManager.clearPathProgress(seq, ifPath)
                return state.result
            } finally {
                await stopBranches(!isActive())
            }
        },
        isContainer: true
    },
    chatChoice: {
        /**
         * Validates options shared by conditional and fallback chatChoice branches.
         * @param {Object} branch - Branch definition.
         * @param {string[]} requiredKeys - Structural keys permitted for this branch.
         * @param {string[]} messageTypes - Supported message types.
         * @returns {boolean}
         */
        validateBranchOptions(branch, requiredKeys, messageTypes) {
            const allowedKeys = new Set([...requiredKeys, 'isMessed', 'messageType', 'messageTypeExclude', 'retry'])
            if (Object.keys(branch).some(key => !allowedKeys.has(key))) return false
            if (branch.retry !== undefined && typeof branch.retry !== 'boolean') return false
            if (branch.isMessed !== undefined && !['any', 'clear', 'messed'].includes(branch.isMessed)) return false
            for (const key of ['messageType', 'messageTypeExclude']) {
                if (branch[key] !== undefined && (!Array.isArray(branch[key])
                    || branch[key].some(value => !messageTypes.includes(value)))) return false
            }
            return true
        },
        /**
         * Compares one heard text with a branch's alternatives without affecting legacy chat listeners.
         * @param {ChatChoiceWhen} when - The branch matcher.
         * @param {string} text - The text actually heard by the NPC.
         * @returns {boolean}
         */
        matchesText(when, text) {
            if (when.chatPreset !== undefined) return NPCManager.matchesChatPreset(when, text)
            const mode = when.mode ?? 'includes'
            if (mode === 'any' || !when.text) return true
            const heardText = text
            const alternatives = Array.isArray(when.text) ? when.text : [when.text]
            switch (mode) {
                case 'equal': return alternatives.some(value => heardText === value)
                case 'includes': return alternatives.some(value => heardText.includes(value))
                case 'notEqual': return alternatives.every(value => heardText !== value)
                case 'notIncludes': return alternatives.every(value => !heardText.includes(value))
                default: return false
            }
        },
        /**
         * Selects one ordered response with branch-level filters and resumes saved bodies or branch retries.
         * @param {Element} element - The owning chatChoice element.
         * @returns {Promise<SequenceElementResponce>}
         */
        run: async (element) => {
            const seq = element.path.sequence
            const entity = seq.entity
            const choicePath = element.path.pathArray
            const options = element.object
            const branches = options.elements
            const timer = options.timer
            const timerIndex = branches.length
            const delayTicks = Number.isSafeInteger(options.delayTicks) ? options.delayTicks : 20
            if (!Number.isSafeInteger(delayTicks) || delayTicks < 0) {
                console.error(`NPCManager: Invalid chatChoice delayTicks at path ${choicePath} in sequence ${seq.id}`)
                return 'fail'
            }
            const stateKey = `${dPPrefix}chatChoice_${choicePath.join('_')}`
            let currentResolve
            let cancelDelay
            let cancelTimerWait
            /** Checks ownership before listening, launching children or mutating saved state. */
            const isActive = () => NPCManager.isSequenceRunCurrent(entity, seq.runToken)
                && !element.ownerThread?.isAborted
            /** Cancels only this container's descendants, optionally preserving saved checkpoints. */
            const stopBranches = async preserveProgress => {
                const threads = seq.activeThreads.filter(thread => {
                    const path = thread.currentPath ?? thread.path.pathArray
                    return path.length > choicePath.length
                        && choicePath.every((value, index) => path[index] === value)
                })
                for (const thread of threads) thread.abort(preserveProgress)
                await Promise.all(threads.map(thread => thread.currentExecution))
            }
            /** Removes this listener synchronously so cancelled runs cannot consume replacement replies. */
            element.onCancel = () => {
                cancelDelay?.()
                cancelTimerWait?.()
                if (!currentResolve) return
                const resolve = currentResolve
                NPCManager.unregisterChatListener(entity, resolve)
                currentResolve = undefined
                resolve({ cancelled: true })
            }
            if (!isActive()) return 'doNotClearSequenceData'
            let state = gDP(entity, stateKey)
            if (state !== undefined && (!state || !['waiting', 'delay', 'body', 'complete'].includes(state.phase)
                || (state.phase === 'waiting' ? state.chosenBranch !== null
                    : !Number.isInteger(state.chosenBranch) || state.chosenBranch < 0
                    || state.chosenBranch >= branches.length + (timer ? 1 : 0))
                || state.phase === 'complete' && !['success', 'fail', 'finishThread'].includes(state.result)
                || state.phase === 'delay' && (!Number.isSafeInteger(state.remainingDelayTicks) || state.remainingDelayTicks < 0
                    || state.chosenBranch === timerIndex
                    || Object.prototype.hasOwnProperty.call(branches[state.chosenBranch], 'else'))
                || timer && (state.timerFired !== undefined && typeof state.timerFired !== 'boolean'
                    || state.remainingTimerTicks !== undefined && (!Number.isSafeInteger(state.remainingTimerTicks)
                        || state.remainingTimerTicks < 0 || state.remainingTimerTicks > timer.delay)))) {
                console.error(`NPCManager: Invalid chatChoice checkpoint at path ${choicePath} in sequence ${seq.id}`)
                return 'doNotClearSequenceData'
            }
            if (state === undefined) {
                state = { phase: 'waiting', chosenBranch: null }
                sDP(entity, stateKey, state)
            }
            const timerProgress = timer ? {
                timerFired: state.timerFired ?? false,
                remainingTimerTicks: state.remainingTimerTicks ?? timer.delay
            } : {}
            /** Saves the current phase together with durable inactivity progress, when configured. */
            const saveState = () => {
                state = { ...state, ...timerProgress }
                sDP(entity, stateKey, state)
            }
            saveState()
            try {
                while (isActive()) {
                    if (state.phase === 'waiting') {
                        const message = await new Promise((resolve, reject) => {
                            let waiting = true
                            const cancelled = new Promise(cancel => { cancelTimerWait = () => cancel(false) })
                            /** Ends this waiting round synchronously, preventing stale timer ticks from selecting another body. */
                            const finishWaiting = result => {
                                if (!waiting) return
                                waiting = false
                                cancelTimerWait?.()
                                cancelTimerWait = undefined
                                if (currentResolve) NPCManager.unregisterChatListener(entity, currentResolve)
                                currentResolve = undefined
                                resolve(result)
                            }
                            /** Persists the first matching decision before resolving or launching its body. */
                            currentResolve = result => {
                                if (result?.cancelled) { finishWaiting(result); return }
                                if (!waiting || !isActive() || state.phase !== 'waiting') return false
                                try {
                                    const index = branches.findIndex(branch => {
                                        if (!NPCManager.chatChoiceMessageAllows(branch, result)) return false
                                        return Object.prototype.hasOwnProperty.call(branch, 'else')
                                            || elementsRegistry.chatChoice.matchesText(branch.when, result.heardText)
                                    })
                                    if (index < 0) return false
                                    if (timer) timerProgress.remainingTimerTicks = timer.delay
                                    state = delayTicks > 0
                                        ? { phase: 'delay', chosenBranch: index, remainingDelayTicks: delayTicks }
                                        : { phase: 'body', chosenBranch: index }
                                    saveState()
                                    finishWaiting(result)
                                } catch (error) { reject(error) }
                            }
                            NPCManager.registerChatListener(entity, {
                                mode: 'any',
                                isMessed: 'any',
                                // Branch-level filters are applied after this broad listener receives the message.
                                messageTypeExclude: []
                            }, currentResolve, choicePath)
                            if (timer && (!timerProgress.timerFired || timer.repeat === true)) {
                                /** Counts only this active waiting round; messages rejected by every branch leave it untouched. */
                                const countInactivity = async () => {
                                    while (waiting && isActive() && state.phase === 'waiting') {
                                        if (timerProgress.remainingTimerTicks > 0) {
                                            const elapsed = await Promise.race([sleep(1).then(() => true), cancelled])
                                            if (!elapsed || !waiting || !isActive() || state.phase !== 'waiting') return
                                            timerProgress.remainingTimerTicks--
                                        }
                                        if (timerProgress.remainingTimerTicks === 0) {
                                            timerProgress.timerFired = true
                                            state = { phase: 'body', chosenBranch: timerIndex }
                                            saveState()
                                            finishWaiting({ timer: true })
                                            return
                                        }
                                        saveState()
                                    }
                                }
                                countInactivity().catch(reject)
                            }
                        })
                        if (!isActive()) return 'doNotClearSequenceData'
                        if (message?.cancelled) return 'finishThread'
                    }
                    if (state.phase === 'delay') {
                        const cancelled = new Promise(resolve => { cancelDelay = () => resolve(false) })
                        while (state.remainingDelayTicks > 0) {
                            const elapsed = await Promise.race([sleep(1).then(() => true), cancelled])
                            if (!isActive()) return 'doNotClearSequenceData'
                            if (!elapsed) return 'finishThread'
                            state.remainingDelayTicks--
                            saveState()
                        }
                        cancelDelay = undefined
                        state = { phase: 'body', chosenBranch: state.chosenBranch }
                        saveState()
                    }
                    if (state.phase === 'body') {
                        const rootPath = [...choicePath, state.chosenBranch]
                        const savedPaths = seq.threadTable.getChildPathsFor(rootPath)
                        const fromStep = savedPaths.length > 0 ? savedPaths[0][rootPath.length] : 0
                        const thread = new Thread(new Path(seq, rootPath))
                        element.childThread = thread
                        const response = await thread.run(fromStep)
                        if (!isActive() || response === 'doNotClearSequenceData') return 'doNotClearSequenceData'
                        state.phase = 'complete'
                        state.result = response
                        saveState()
                    }
                    await stopBranches(false)
                    if (!isActive()) return 'doNotClearSequenceData'
                    const isTimerBody = !!timer && state.chosenBranch === timerIndex
                    const retry = state.result === 'success' && (isTimerBody || branches[state.chosenBranch].retry === true)
                    NPCManager.clearPathProgress(seq, choicePath)
                    if (!retry) return state.result
                    if (timer) timerProgress.remainingTimerTicks = timer.delay
                    state = { phase: 'waiting', chosenBranch: null }
                    saveState()
                }
                return 'doNotClearSequenceData'
            } finally {
                cancelDelay = undefined
                cancelTimerWait?.()
                cancelTimerWait = undefined
                if (currentResolve) NPCManager.unregisterChatListener(entity, currentResolve)
                currentResolve = undefined
                await stopBranches(!isActive())
            }
        },
        isContainer: true
    },
    fork: {
        /** Races resumable trigger threads, settles losers, then runs the saved winner's body. */
        run: async (element) => {
            const seq = element.path.sequence
            const entity = seq.entity
            const threadTable = seq.threadTable
            const forkPath = element.path.pathArray
            const options = element.object.elements
            const stateKey = `${dPPrefix}fork_${forkPath.join('_')}`
            /** Checks ownership before any asynchronous continuation changes saved state. */
            const isActive = () => NPCManager.isSequenceRunCurrent(entity, seq.runToken)
                && !element.ownerThread?.isAborted
            /** Runs a virtual branch from its saved immediate step; nested containers restore themselves. */
            const runBranch = (index, phase) => {
                const rootPath = [...forkPath, index, phase === 'trigger' ? 0 : 1]
                const savedPaths = threadTable.getChildPathsFor(rootPath)
                const fromStep = savedPaths.length > 0 ? savedPaths[0][rootPath.length] : 0
                return new Thread(new Path(seq, rootPath)).run(fromStep)
            }
            /** Cancels and settles only this fork's descendants, optionally retaining checkpoints. */
            const stopBranches = async (preserveProgress) => {
                const threads = seq.activeThreads.filter(thread => {
                    const path = thread.currentPath ?? thread.path.pathArray
                    return path.length > forkPath.length
                        && forkPath.every((value, index) => path[index] === value)
                })
                for (const thread of threads) thread.abort(preserveProgress)
                await Promise.all(threads.map(thread => thread.currentExecution))
            }
            /** Clears descendant paths and container checkpoints after a normal fork exit. */
            const clearProgress = () => {
                NPCManager.clearPathProgress(seq, forkPath)
            }
            if (!isActive()) return 'doNotClearSequenceData'
            let state = gDP(entity, stateKey)
            if (!state || !Object.prototype.hasOwnProperty.call(state, 'winner') || (state.winner !== null
                && (!Number.isInteger(state.winner) || state.winner < 0 || state.winner >= options.length))
                || !['trigger', 'then', 'complete'].includes(state.phase)
                || !Array.isArray(state.triggerStates)
                || state.triggerStates.length !== options.length
                || state.triggerStates.some(value => !['pending', 'running', 'failed', 'complete'].includes(value))
                || (state.phase === 'trigger') !== (state.winner === null)) {
                state = { winner: null, phase: 'trigger', triggerStates: options.map(() => 'pending') }
                sDP(entity, stateKey, state)
            }

            try {
                if (state.phase === 'trigger') {
                    const pendingTriggers = new Map()
                    for (let index = 0; index < options.length; index++) {
                        if (!isActive()) break
                        if (state.triggerStates[index] === 'failed') continue
                        state.triggerStates[index] = 'running'
                        sDP(entity, stateKey, state)
                        const execution = runBranch(index, 'trigger').then(response => {
                            if (isActive() && state.phase === 'trigger' && response !== 'doNotClearSequenceData') {
                                state.triggerStates[index] = response === 'success' ? 'complete' : 'failed'
                                if (response === 'success') {
                                    state.winner = index
                                    state.phase = 'then'
                                }
                                sDP(entity, stateKey, state)
                            }
                            return { index, response }
                        })
                        pendingTriggers.set(index, execution)
                    }
                    while (pendingTriggers.size > 0 && state.winner === null) {
                        const outcome = await Promise.race(pendingTriggers.values())
                        pendingTriggers.delete(outcome.index)
                        if (!isActive() || outcome.response === 'doNotClearSequenceData') return 'doNotClearSequenceData'
                    }
                    await stopBranches(!isActive())
                    await Promise.all(pendingTriggers.values())
                    if (!isActive()) return 'doNotClearSequenceData'
                    if (state.winner === null) {
                        clearProgress()
                        return 'fail'
                    }
                }
                if (state.phase === 'then') {
                    const thenResponse = await runBranch(state.winner, 'then')
                    if (!isActive() || thenResponse === 'doNotClearSequenceData') return 'doNotClearSequenceData'
                    state.phase = 'complete'
                    state.result = thenResponse === 'success' ? 'success' : 'fail'
                    sDP(entity, stateKey, state)
                }
                await stopBranches(false)
                if (!isActive()) return 'doNotClearSequenceData'
                clearProgress()
                return state.result ?? 'success'
            } finally {
                await stopBranches(!isActive())
            }
        },
        isContainer: true
    },
    merge: {
        /** Restores parallel branches and settles every descendant before clearing merge checkpoints. */
        run: async (element) => {
            const seq = element.path.sequence
            const threadTable = seq.threadTable
            const parentPathArray = element.path.pathArray
            const seqElement = element.object
            const branches = seqElement.sequence
            const mode = seqElement.mode ?? 'awaitAll'
            const stateKey = `${dPPrefix}merge_${parentPathArray.join('_')}`
            const stopOnFailure = !!getForkBodyForPath(seq.body, parentPathArray)

            // Persist branch status as well as child paths so leaf steps can be resumed after reload.
            const savedBranchStates = gDP(seq.entity, stateKey)
            const restoredChildPaths = threadTable.getChildPathsFor(parentPathArray)
            let branchStates = savedBranchStates
            if (!Array.isArray(branchStates) || branchStates.length !== branches.length
                || branchStates.some(value => !['pending', 'running', 'complete', 'failed'].includes(value))) {
                branchStates = branches.map((_, i) => restoredChildPaths.some(path => path[parentPathArray.length] === i) ? 'running' : 'pending')
                sDP(seq.entity, stateKey, branchStates)
            }
            /** Checks that this merge still owns its paths after any await. */
            const isActive = () => NPCManager.isSequenceRunCurrent(seq.entity, seq.runToken)
                && !element.ownerThread?.isAborted
            /** Checks whether a branch has a durable terminal outcome. */
            const isComplete = state => state === 'complete' || state === 'failed'
            const hasCompletedBranch = mode === 'race'
                ? branchStates.some(isComplete)
                : mode === 'awaitOnlyAt0Position' && isComplete(branchStates[0])
            const activeBranchIndexes = hasCompletedBranch
                ? []
                : branches.map((_, i) => i).filter(i => branchStates[i] !== 'complete'
                    && !(stopOnFailure && branchStates[i] === 'failed'))
            let mergeIsActive = true

            // Fire each unfinished branch once. ThreadTable saves the current leaf step too.
            const branchThreads = []
            for (const i of activeBranchIndexes) {
                if (!isActive()) break
                branchStates[i] = 'running'
                threadTable.addPath([...parentPathArray, i])
                sDP(seq.entity, stateKey, branchStates)
                const thread = new Thread(new Path(seq, parentPathArray))
                const execution = thread.run(i, true).then(response => {
                    if (response === 'doNotClearSequenceData' && isActive()) NPCManager.suspendSequenceRun(seq.entity)
                    if (mergeIsActive && response !== 'doNotClearSequenceData'
                        && isActive()) {
                        branchStates[i] = stopOnFailure && response !== 'success' ? 'failed' : 'complete'
                        sDP(seq.entity, stateKey, branchStates)
                    }
                    if (response !== 'doNotClearSequenceData' && mergeIsActive
                        && isActive()) {
                        threadTable.removePath([...parentPathArray, i], true)
                    }
                    return response
                })
                branchThreads.push({ i, thread, execution })
            }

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
                const response = await awaitBranches()
                if (!isActive() || response === 'doNotClearSequenceData'
                    || Array.isArray(response) && response.includes('doNotClearSequenceData')) {
                    return 'doNotClearSequenceData'
                }
            } finally {
                mergeIsActive = false
                const threads = seq.activeThreads.filter(thread => {
                    const path = thread.currentPath ?? thread.path.pathArray
                    return path.length > parentPathArray.length
                        && parentPathArray.every((value, index) => path[index] === value)
                })
                const preserveProgress = !isActive()
                for (const thread of threads) thread.abort(preserveProgress)
                await Promise.all(threads.map(thread => thread.currentExecution))
                await Promise.all(branchThreads.map(branch => branch.execution))
                if (isActive()) {
                    NPCManager.clearPathProgress(seq, parentPathArray)
                }
            }

            if (!isActive()) return 'doNotClearSequenceData'
            const relevantStates = mode === 'awaitOnlyAt0Position' ? branchStates.slice(0, 1) : branchStates
            if (stopOnFailure && relevantStates.some(state => state === 'failed')) return 'fail'
            return 'success'
        },
        isContainer: true
    },
    goto: {
        /** Navigates to bait and always settles and cleans its interval on cancellation or API errors. */
        run: async (element) => {
            const e = element.path.sequence.entity
            const seq = element.path.sequence
            const baitBlockId = seq.baitBlockId
            if (!baitBlockId) return 'fail'
            e.removeTag('bait_reached')
            const resolvedLocation = NPCManager.addOffset(e, element.object.location)
            let isCancelled = false
            const result = await new Promise(resolve => {
                let block
                let intervalId
                let settled = false
                let ticksElapsed = 0
                /** Removes only bait still owned by this navigation and resolves exactly once. */
                const finish = response => {
                    if (settled) return
                    settled = true
                    if (intervalId !== undefined) system.clearRun(intervalId)
                    try {
                        if (block?.typeId === baitBlockId) block.setType('minecraft:air')
                    } catch { /* Cleanup is best-effort in unloaded chunks. */ }
                    resolve(response)
                }
                /** Releases navigation synchronously before a replacement run can place new bait. */
                const cancel = () => {
                    isCancelled = true
                    finish('invalid')
                }
                element.onCancel = cancel
                element.cancelPromise?.then(cancel)
                try {
                    block = e.dimension.getBlock(resolvedLocation)
                    if (!block) {
                        e.teleport(resolvedLocation)
                        finish('reached')
                        return
                    }
                    block.setType(baitBlockId)
                    e.triggerEvent('arx:add_bait_sensor')
                    intervalId = system.runInterval(() => {
                        try {
                            if (isCancelled || !NPCManager.isSequenceRunCurrent(e, seq.runToken)) {
                                finish('invalid')
                                return
                            }
                            if (!e.dimension.isChunkLoaded(e.location)) {
                                NPCManager.Freeze.freeze(e)
                                finish('invalid')
                                return
                            }
                            ticksElapsed += baitListeningTickSpeed
                            if (e.getTags().includes('bait_reached')) {
                                e.removeTag('bait_reached')
                                finish('reached')
                            } else if (ticksElapsed >= defaultTimeout * 20) {
                                e.teleport(resolvedLocation)
                                finish('reached')
                            }
                        } catch (error) {
                            console.error(`NPCManager navigation failed: ${error}`)
                            finish('fail')
                        }
                    }, baitListeningTickSpeed)
                } catch (error) {
                    console.error(`NPCManager navigation failed: ${error}`)
                    finish('fail')
                }
            })
            if (!NPCManager.isSequenceRunCurrent(e, seq.runToken)) return 'doNotClearSequenceData'
            if (isCancelled) return 'finishThread'
            return result === 'reached' ? 'success' : 'fail'
        }
    },
    wait: {
        /** Waits a finite nonnegative duration; invalid durations cannot succeed as fork triggers. */
        run: async (element) => {
            const ticks = Math.round(element.object.ticks ?? element.object.seconds * 20)
            if (!Number.isFinite(ticks) || ticks < 0) {
                console.error(`NPCSequence: Wait element ${element.path.toString()} on seq ${element.path.sequence.id}: invalid (ticks | seconds) value provided`)
                return 'fail'
            }
            if (ticks > 0) await sleep(ticks)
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
        /** Registers a raw-text or preset listener and releases it on completion or cancellation. */
        async run(element) {

            const seqElement = element.object
            const e = element.path.sequence.entity
            if (seqElement.chatPreset !== undefined && !NPCManager.isValidChatPresetMatcher(seqElement)) {
                console.error(`NPCManager: Invalid chatPreset matcher at path ${element.path.pathArray}`)
                return 'fail'
            }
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
                        chatPreset: seqElement.chatPreset,
                        mode: seqElement.mode ?? (seqElement.chatPreset === undefined ? 'includes' : 'equal'),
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
            return NPCManager.isSequenceRunCurrent(e, element.path.sequence.runToken) ? 'fail' : 'finishThread'
        }
    },
    lightPost: {
        async run() { } // Do nothing
    },
    jumpToLightPost: {
        /** Moves the owning thread to a sibling marker without recursively launching duplicate threads. */
        async run(element) {
            const seqElement = element.object
            const pathArrayToJumpTo = element.path.sequence.lightPostMap.get(seqElement.name)

            if (!pathArrayToJumpTo) {
                console.warn(`Lightpost with name ${seqElement.name}, requred by element jumpToLightPost at path ${element.path.toString()} do not exist on sequence ${element.path.sequence.id}`)
                return 'fail'
            }
            const pathToJumpTo = new Path(element.path.sequence, pathArrayToJumpTo)
            if (!arePathArraysEqual(element.path.getParentPath().pathArray, pathToJumpTo.getParentPath().pathArray)) {
                console.warn(`NPCManager: jumpToLightPost cannot cross container boundaries; use transit with a lightPost instead`)
                return 'fail'
            }
            element.jumpToPath = pathToJumpTo
            return 'success'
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
        return Array.isArray(this.pathArray)
            && this.pathArray.every(index => Number.isInteger(index) && index >= 0)
            && this.#exists()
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

/** @typedef {'finishThread' | 'success' | 'fail' | 'doNotClearSequenceData'} SequenceElementResponce */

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
        const subsequenceTypes = ['subsequence', 'cycle', 'merge', 'fork', 'if', 'chatChoice']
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
        return (sequenceObject !== null && typeof sequenceObject === 'object'
            && Object.prototype.hasOwnProperty.call(elementsRegistry, sequenceObject.type))
    }

    /**
     * Execute the element and wait for its end
     * @returns {SequenceElementResponce}
     */
    async execute() {
        if (!this.isValid || !this.object) return 'fail'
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

/** @typedef {SequenceElementResponce} ThreadResponce */

/**
 * A sequential body runner created from a container path; merge branches are bounded to one step.
 */
class Thread {

    /**
     * @param {Path} path
     */
    constructor(path) {
        this.isValid = true
        this.path = path

        // Check
        {
            if (!path?.isValid) {
                console.warn('Trying to create a thread instance with an invalid Path')
                this.isValid = false
                return
            }
        }

        // Initialize
        this.isAborted = false
        this.path = path
        this.currentPath = undefined
        this.stopOnFailure = !!getForkBodyForPath(path.sequence.body, path.pathArray)
        this.cancelPromise = new Promise(resolve => { this.cancel = resolve })

        NPCManager.log(`A thread created for path ${path.toString()}, seq ${path.sequence.id}`)
    }

    /**
     * Cancels this runner and its active descendants, releasing chat/navigation waits.
     * Preserving progress leaves saved paths intact for unload/reload restoration.
     */
    abort(preserveProgress = false) {
        if (!this.isValid || this.isAborted) return
        this.isAborted = true
        this.preserveProgress = preserveProgress
        this.currentElement?.onCancel?.()
        this.cancel()

        // Descendants may be waiting in containers or detached subsequences.
        if (this.currentPath) {
            for (const thread of [...this.path.sequence.activeThreads]) {
                const path = thread.currentPath ?? thread.path.pathArray
                if (thread !== this && path.length > this.currentPath.length
                    && this.currentPath.every((value, index) => path[index] === value)) {
                    thread.abort(preserveProgress)
                }
            }
        }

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
        if (this.currentExecution) return this.currentExecution
        // Keep a reference to the current execution, so it can be awaited later
        // (e.g. by runSequence before clearing the sequence data)
        this.currentExecution = this.#run(fromStep, stopAfterCurrentStep).then(response => {
            if (response === 'doNotClearSequenceData'
                && NPCManager.isSequenceRunCurrent(this.path?.sequence?.entity, this.path?.sequence?.runToken)) {
                this.path.sequence.preserveProgress = true
                NPCManager.suspendSequenceRun(this.path.sequence.entity)
            }
            return response
        })
        return this.currentExecution
    }

    /**
     * Thread execution body
     * @param {number} [fromStep=0]
     * @param {boolean} [stopAfterCurrentStep=false]
     * @returns {Promise<ThreadResponce>}
     */
    async #run(fromStep = 0, stopAfterCurrentStep = false) {
        // Thread is not valid
        if (!this.isValid) {
            console.warn(`Cannot RUN an invalid thread`)
            return 'fail'
        }
        if (this.isAborted) return this.preserveProgress ? 'doNotClearSequenceData' : 'finishThread'
        NPCManager.log(`A thread RUNNED for sequence ${this.path.sequence.id}, path ${this.path.toString()}, from step ${fromStep}`)
        const e = this.path.sequence.entity

        // Check, if an entity is valid
        if (!e || !e.isValid) {
            console.warn('Entity is invalid or is not loaded, stopping sequence')
            NPCManager.removeEntity(e)
            NPCManager.unregisterChatListener(e)
            return 'doNotClearSequenceData'
        }
        if (!NPCManager.isSequenceRunCurrent(e, this.path.sequence.runToken)) return 'doNotClearSequenceData'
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

        if (this.path.getElement().object?.sequence?.length === 0) {
            this.path.sequence.activeThreads = this.path.sequence.activeThreads.filter(thread => thread !== this)
            return 'success'
        }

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
                    return this.preserveProgress ? 'doNotClearSequenceData' : 'finishThread'
                }
                if (!NPCManager.isSequenceRunCurrent(e, this.path.sequence.runToken)) return 'doNotClearSequenceData'
                if (!e.dimension.isChunkLoaded(e.location)) {
                    NPCManager.Freeze.freeze(e)
                    return 'doNotClearSequenceData'
                }

                // Get element
                element = new Element(pathToElement)
                element.cancelPromise = this.cancelPromise
                element.ownerThread = this
                this.currentElement = element

                // Run element
                const execution = element.execute().then(value => ({ value }))
                const result = await Promise.race([
                    execution,
                    this.cancelPromise.then(() => ({ cancelled: true }))
                ])
                if (result.cancelled) {
                    if (!this.preserveProgress && this.currentPath
                        && NPCManager.isSequenceRunCurrent(e, this.path.sequence.runToken)) {
                        for (const childPath of this.path.sequence.threadTable.getChildPathsFor(this.currentPath)) {
                            this.path.sequence.threadTable.removePath(childPath, true)
                        }
                        this.path.sequence.threadTable.removePath(this.currentPath, true)
                    }
                    return this.preserveProgress ? 'doNotClearSequenceData' : 'finishThread'
                }
                response = result.value
                if (this.isAborted) return this.preserveProgress ? 'doNotClearSequenceData' : 'finishThread'
                if (!NPCManager.isSequenceRunCurrent(e, this.path.sequence.runToken)) {
                    return 'doNotClearSequenceData'
                }
                if (!e.dimension.isChunkLoaded(e.location)) {
                    NPCManager.Freeze.freeze(e)
                    return 'doNotClearSequenceData'
                }

                // Process responce
                if (response === 'doNotClearSequenceData') return response
                if (response === 'fail' && this.stopOnFailure) {
                    this.path.sequence.threadTable.removePath(pathToElement.pathArray, true)
                    return 'fail'
                }
                if (response === 'fail') console.warn(`An sequence ${this.path.sequence.id} element on path ${pathToElement.pathArray} has reported a failure`)
                else if (response === 'finishThread') {
                    NPCManager.log(`Thread ${this.path.toString()} of sequence ${this.path.sequence.id} FINISHED by flag "finishThread"`)
                    // Best-effort: the path may already be gone from the shared per-entity hub
                    // (e.g. a `transit` hand-off reset it), which is a legitimate teardown.
                    this.path.sequence.threadTable.removePath(pathToElement.pathArray, true)
                    this.path.sequence.activeThreads = this.path.sequence.activeThreads.filter(thread => thread !== this)
                    return 'finishThread'
                }

                if (element.jumpToPath) {
                    const target = element.jumpToPath
                    this.path.sequence.threadTable.replacePathWith(pathToElement.pathArray, target.pathArray)
                    pathToElement = target
                    this.currentPath = target.pathArray
                    await Promise.race([sleep(1), this.cancelPromise])
                    continue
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
            return 'fail'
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
        if (this.body.length === 0) return 'success'

        // Get only root threads
        if (!Array.isArray(threadTable.hub) || threadTable.hub.some(path =>
            !Array.isArray(path) || path.length === 0 || !new Path(this, path).isValid)) {
            console.error(`NPCManager: Invalid saved paths for sequence ${this.id}; checkpoints were preserved`)
            return 'doNotClearSequenceData'
        }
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

    // Presets are input vocabularies, not localized player-facing output.
    static CHAT_PRESETS = Object.freeze({
        yes: Object.freeze(['yes', 'yeah', 'yep', 'yup', 'ya', 'ye', 'yeh', 'yh', 'yah', 'yas', 'sure', 'of course', 'ofc', 'definitely', 'totally',
            'why not', 'uh huh', 'uh-huh', 'mm hmm', 'mm-hmm', 'aye', 'aye aye', 'yea', 'for sure', 'no doubt', 'facts', 'true', 'word', 'you bet', 'bet', 'on god', 'fosho', 'fo sho',
            'ok', 'okay', 'okey', 'oki', 'k', 'kk', 'kay', 'okie dokie', 'aight', 'mhm', 'mhmm', 'y', 'sure thing', 'all right',
            'alright', 'right on', 'go ahead', 'go for it', 'do it', "let's go", 'lets go', 'fine', 'fine by me', 'please', 'pls', 'yes please',
            'i do', 'i want to', 'yes i do', 'i agree', 'i am in', 'count me in', 'agreed', 'exactly', 'that works', 'sounds good', 'works for me',
            'roger', 'roger that', 'copy that', 'deal', 'you got it', 'say no more', 'say less', 'cool', 'sweet', 'indeed', 'amen',

            'да', 'да да', 'да-да', 'да-да-да', 'ага', 'угу', 'ага ага', 'ага-ага', 'угу угу', 'угу-угу',
            'агада', 'ну да ага', 'угу ага', 'конечно', 'да конечно', 'ага конечно', 'можно',
            'ну да', 'да ну', 'дада', 'ок', 'оке', 'окей', 'ок ок', 'ок-ок', 'окей окей', 'ну ок',
            'хорошо', 'ну хорошо', 'ладно', 'ну ладно', 'ладно ладно', 'ладно-ладно', 'лан', 'го', 'гоу', 'ну го',
            'хочу', 'да, хочу', 'не откажусь', 'найс', 'разумеется', 'само собой', 'естественно',
            'ясное дело', 'понятное дело', 'точно', 'точняк', 'именно', 'именно так', 'верно',
            'идёт', 'по рукам', 'договорились', 'замётано', 'заметано', 'как скажешь',
            'пусть так', 'да будет так', 'быть по сему', 'так точно', 'есть', 'слушаюсь', 'будет сделано',
            'согласен', 'согласна', 'согласны', 'я согласен', 'я согласна', 'я за', 'только за', 'не против',
            'с радостью', 'с удовольствием', 'почему бы и нет', 'почему нет', 'пожалуйста',
            'давай', 'ну давай', 'давай давай', 'давай-давай',
            'без базара', 'базара нет', 'базару нет', 'сто пудов', 'сто пудов да', 'сто процентов',
            'по любому', 'без вопросов', 'железно', 'отвечаю', 'зуб даю']),

        no: Object.freeze(['no', 'nope', 'nah', 'no thanks', 'no thank you', 'n', 'no way', 'never',
            'not really', "i don't want to", 'i dont want to', 'no i dont', 'nope thanks', 'nah thanks',
            'no pls', 'no please',

            'нет', 'неа', 'не-а', 'нет спасибо', 'ни за что', 'не хочу', 'не надо',
            'не стоит', 'да нет', 'нет да', 'не', 'нее', 'неть', 'неет', 'нет нет', 'не сейчас', 'потом', 'без шансов', 'нету', 'не не', 'не-не', 'нетушки', 'нет и нет', 'неа не', 'нее не', 'нет не хочу', 'нетушки пока', 'не сегодня', 'отстань', 'отстаньте', 'уйди', 'уйдите', 'отойди', 'не мешай', 'не лезь',
            'nah', 'naw', 'nuh uh', 'nah fam', 'no way jose', 'no can do', 'not happening', 'never ever', 'hell no', 'no mate', 'i said no', 'still no', 'i dont think so', 'no thanks i dont want', 'правда не хочу', 'да нет отстань']),

        maybe: Object.freeze(['maybe', 'perhaps', 'possibly', 'not sure', "i don't know", 'i dont know',
            'idk', 'dunno', 'no idea', 'i have no idea', 'who knows', 'i guess', 'i suppose',
            'not really sure', 'unsure', 'i am not sure',

            'возможно', 'может быть', 'наверное', 'пожалуй',
            'не знаю', 'не уверен', 'не уверена', 'мб', 'хз', 'фиг знает', 'без понятия',
            'не знаю даже', 'даже не знаю', 'не скажу', 'может', 'может и да', 'может и нет',
            '50 на 50', 'пятьдесят на пятьдесят', 'как получится', 'посмотрим', 'не понятно', 'непонятно', 'вряд ли', 'не факт', 'не решил', 'не решила', 'подумаю', 'надо подумать', 'как знать', 'как карта ляжет', 'там видно будет', 'зависит', 'может быть потом', 'как пойдёт', 'не решил ещё', 'не решила ещё',
            'its possible', 'cant say', 'hard to say', 'maybe later', 'prolly', 'probably', 'could be', 'might', 'might be', 'not sure yet', 'dunno maybe', 'eh maybe', 'ask me later']),

        repeat: Object.freeze(['repeat', 'repeat please', 'please repeat', 'repeat that', 'please repeat that',
            'say that again', 'say it again', 'again', 'once more', 'what', 'what did you say', 'what was that',
            'what did you just say', 'could you repeat that', 'can you repeat that', 'can you say that again',
            'could you say that again', "i didn't hear", "i didn't hear you", 'i did not hear',
            "i didn't catch that", 'i did not catch that', 'come again', 'pardon', 'pardon me', 'huh', 'eh',

            'повтори', 'повтори пожалуйста', 'повторите', 'повторите пожалуйста', 'что', 'чё', 'шо',
            'чего', 'ась', 'не понял', 'не поняла', 'повтор', 'повтори еще раз', 'еще раз', 'ещо',
            'ещо раз', 'скажи еще раз', 'что ты сказал', 'что ты сказала', 'что вы сказали', 'что что',
            'что-что', 'не расслышал', 'не расслышала', 'я не расслышал', 'я не расслышала',
            'не услышал', 'не услышала', 'я не услышал', 'я не услышала', 'громче', 'повтори громче',
            'не слышу', 'я не слышу', 'не разобрал', 'не разобрала', 'чего-чего', 'кто-кто', 'чё ты сказал', 'что там сказал', 'опять не услышал', 'повтори-ка', 'повторите-ка', 'повтори ка', 'повторите ка',
            'again please', 'one more time', 'one more time please', 'say it once more', 'what was that again', 'i missed that', 'speak up', 'louder please', 'say it louder', 'ещё', 'ещё раз', 'ещё разок', 'ещё раз пожалуйста', 'повтори ещё разок', 'повторите ещё раз', 'можно ещё раз', 'ну повтори', 'повтори ещё', 'и ещё раз', 'говори громче', 'погромче']),

        insult: Object.freeze(['fuck you', 'fuck off', 'go fuck yourself', 'piss off', 'damn you',
            'shut up', 'shut the fuck up', 'shut your mouth', 'shut it', 'zip it', 'can it',
            'dummy', 'idiot', 'moron', 'imbecile', 'fool', 'stupid', 'dumb', 'dumbest', 'dumbass', 'dumb ass',
            'jackass', 'retard', 'retarded', 'dork', 'loser', 'scum', 'trash', 'garbage', 'punk', 'creep',
            'weirdo', 'freak', 'psycho', 'twat', 'wanker', 'arsehole', 'asshole', 'bitch', 'son of a bitch',
            'bitch ass', 'cunt', 'go to hell',
            'never talk to me again', 'i hate you', 'hate you', 'you suck', 'suck', 'you stink',
            'what a loser', 'no one likes you', 'die', 'go die', 'your mom', 'yo mama', 'braindead',
            'smooth brain', 'пошёл нахуй', 'пошел нахуй', 'иди нахуй',

            'отъебись', 'отъебитесь', 'заебал', 'заебала', 'заебали', 'мудак', 'мудила', 'мудень',
            'долбоёб', 'долбоеб', 'уёбок', 'уебок', 'чмо', 'чмошник', 'лох', 'лохушка', 'придурок',
            'придурочная', 'идиот', 'идиотка', 'дурак', 'дура', 'дебил', 'дебилка', 'тупой', 'тупая',
            'тупица', 'кретин', 'имбецил', 'дегенерат', 'дно', 'днище', 'позор', 'позорище', 'урод',
            'уродина', 'бесишь', 'бесишь меня', 'задолбал', 'задолбала', 'достал', 'достала',
            'вали', 'вали отсюда', 'катись', 'катись отсюда', 'заткнись', 'завали', 'рот закрой',
            'не твоё дело', 'не твое дело', 'мне плевать', 'мне похуй', 'сволочь', 'гад', 'гадина', 'скотина', 'козёл', 'олух', 'балбес', 'оболдуй', 'дятел', 'баклан', 'негодяй', 'негодяйка', 'пентюх', 'фофан', 'ротозей', 'заморыш', 'хлюпик', 'пугало', 'чучело', 'тупорылый', 'быдло',
            'clown', 'bozo', 'goof', 'putz', 'schmuck', 'prick', 'halfwit', 'numbnuts', 'knob', 'tosser', 'git', 'dillweed', 'dumb cluck']),

        hi: Object.freeze(['hi', 'hello', 'hey', 'heya', 'yo', 'sup', 'whats up', 'wassup', 'what is up', 'morning',
            'afternoon', 'evening', 'howdy', 'hiya', 'greetings', 'hi there', 'hello there', 'yoohoo',

            'привет', 'прив', 'здаров', 'здорово', 'здрасте', 'здравствуйте', 'хай', 'хей', 'даров', 'приветик', 'салют',
            'здарова', 'ку', 'чао', 'бонжур', 'доброе утро', 'добрый день', 'добрый вечер', 'как дела',
            'здоровеньки', 'привет-привет', 'приветики', 'приветствую', 'салютик', 'эгей', 'yo yo', 'hey there', 'hi ya', 'hi hi', 'hello hello', 'hello again']),

        bye: Object.freeze(['bye', 'goodbye', 'bye bye', 'see ya', 'see you', 'see you later', 'later', 'cya',
            'peace', 'gotta go', 'im out', 'i am out', 'leaving', 'gonna go', 'take care', 'night', 'goodnight',
            'sleep well', 'gn', 'ttyl', 'talk to you later',

            'пока', 'покеда', 'до свидания', 'до свиданья',
            'увидимся', 'свидимся', 'пока пока', 'бывай', 'чао какао', 'аривидерчи', 'до встречи', 'до скорого',
            'спокойной ночи', 'приятных снов', 'я спать', 'пойду я', 'выхожу', 'ливаю', 'лив', 'сваливаю',
            'ухожу', 'пока-пока', 'прощай', 'прощайте', 'мне пора', 'пора мне', 'ну я пошел', 'ну я пошла', 'я ухожу', 'до новых встреч', 'всё пока', 'всё я ушел', 'всё я ушла', 'увидимся позже',
            'bye for now', 'see you around', 'catch you later', 'until next time', 'im leaving', 'gotta bounce', 'bounce', 'take off', 'scram', 'skedaddle', 'bye now', 'ok bye', 'k bye', 'adios', 'peace out', 'laters', 'ttfn', 'ciao']),

        whoAreYou: Object.freeze(['who are you', 'who r u', 'who is you', 'what are you', 'what r u', 'who dis',
            'who this', 'who the hell are you', 'who tf are you', 'identify yourself', 'tell me who you are',
            'who am i talking to', 'who am i speaking to', 'what is your name', 'whats your name', 'whats ur name',
            'your name', 'introduce yourself', 'do i know you', 'who might you be', 'and you are', 'and who are you',

            'кто ты', 'кто вы', 'кто ты такой', 'кто вы такой', 'кто такая', 'кто вы такая', 'что ты такое',
            'кто это', 'кто тут', 'представься', 'представьтесь', 'как тебя зовут', 'как вас зовут', 'ты кто',
            'вы кто', 'ты кто вообще', 'вы кто такие', 'назовись', 'как звать', 'звать тебя как', 'имя',
            'твое имя', 'ваше имя', 'мы знакомы', 'я тебя знаю', 'кто будешь', 'хто ты', 'и кто ты', 'а кто ты', 'кто же ты', 'ты вообще кто', 'а ты кто', 'ну и кто ты', 'как тебя звать', 'как вас звать', 'кто ты есть', 'кто бы ты ни был',
            'who are you again', 'remind me who you are', 'whos that', 'whos there', 'who tf is this', 'who is this person', 'who are you really', 'who might that be']),

        thanks: Object.freeze(['thanks', 'thank you', 'thx', 'ty', 'thank you very much', 'thanks a lot',
            'many thanks', 'appreciate it', 'i appreciate it', 'much appreciated', 'cheers', 'ta', 'thank',
            'thankies', 'tysm', 'thanks so much', 'thank you so much', 'youre the best', 'you are the best',
            'good job', 'well done',

            'спасибо', 'пасибо', 'пасиб', 'спс', 'благодарю', 'большое спасибо',
            'спасибо большое', 'спасибки', 'мерси', 'сяб', 'спасибо огромное', 'благодарствую', 'очень приятно',
            'спасибо тебе', 'спасибо вам', 'выручил', 'выручила', 'спас меня', 'ты лучший', 'ты лучшая',
            'красава', 'красавчик', 'молодец', 'респект', 'уважение', 'ценю', 'спасибочки', 'спасибон', 'от души', 'ну спасибо', 'вот спасибо', 'благодарочка', 'ещё раз спасибо', 'спасибо тебе большое',
            'thanks a bunch', 'thx a lot', 'cheers mate', 'thanks mate', 'appreciate ya', 'youre a star', 'youre a legend', 'legend', 'thanks friend', 'thanks bud', 'tyvm', 'thank you kindly']),
    })

    /**
     * Preset names come from the CHAT_PRESETS keys, the only place phrases are listed.
     * @returns {string[]}
     */
    static getChatPresetNames() { return Object.freeze(Object.keys(this.CHAT_PRESETS)) }

    /**
     * Validates a preset reference without accepting inherited registry names or conflicting text.
     * @param {{chatPreset?: ChatPreset, text?: string | string[], mode?: ExpectChatMessageMode}} matcher - Matcher definition.
     * @returns {boolean}
     */
    static isValidChatPresetMatcher(matcher) {
        return typeof matcher.chatPreset === 'string'
            && this.getChatPresetNames().includes(matcher.chatPreset)
            && matcher.text === undefined
            && (matcher.mode === undefined || ['equal', 'includes', 'notEqual', 'notIncludes', 'any'].includes(matcher.mode))
    }

    /**
     * Normalizes input vocabulary only, leaving literal-text listeners unchanged.
     * @param {string} text - Heard reply or preset phrase.
     * @returns {string}
     */
    static normalizeChatPresetText(text) {
        return text.toLowerCase().replace(/ё/g, 'е')
            .replace(/[.,!?…:;"«»“”()[\]{}]/g, ' ')
            .replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim()
    }

    /**
     * Matches one shared preset with normalized whole replies or explicitly requested whole-phrase inclusion.
     * This is a fixed vocabulary, not natural-language intent detection or negation analysis.
     * @param {{chatPreset: ChatPreset, text?: string | string[], mode?: ExpectChatMessageMode}} matcher - Preset and optional comparison mode.
     * @param {string} inputText - Text actually heard by the NPC.
     * @returns {boolean}
     */
    static matchesChatPreset(matcher, inputText) {
        if (!this.isValidChatPresetMatcher(matcher) || typeof inputText !== 'string') return false
        const text = this.normalizeChatPresetText(inputText)
        const phrases = this.CHAT_PRESETS[matcher.chatPreset]
        const mode = matcher.mode ?? 'equal'
        /** Tests phrase boundaries after normalization rather than matching fragments of words. */
        const includesPhrase = phrase => ` ${text} `.includes(` ${this.normalizeChatPresetText(phrase)} `)
        switch (mode) {
            case 'equal': return phrases.some(phrase => text === this.normalizeChatPresetText(phrase))
            case 'notEqual': return phrases.every(phrase => text !== this.normalizeChatPresetText(phrase))
            case 'includes': return phrases.some(includesPhrase)
            case 'notIncludes': return phrases.every(phrase => !includesPhrase(phrase))
            case 'any': return true
            default: return false
        }
    }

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
     * @property {ChatPreset} [chatPreset] - Preset alternative to literal text.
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
     * Checks branch-level chat filters against one already accepted chat message.
     * @param {ChatChoiceBranch | ChatChoiceElseBranch} branch - Candidate branch.
     * @param {{heardText: string, messageType: MessageType, isClear: boolean}} message - Heard message data.
     * @returns {boolean}
     */
    static chatChoiceMessageAllows(branch, message) {
        const isMessed = branch.when?.isMessed ?? branch.isMessed ?? 'any'
        if (isMessed === 'clear' && !message.isClear) return false
        if (isMessed === 'messed' && message.isClear) return false
        if (Array.isArray(branch.messageType)) return branch.messageType.includes(message.messageType)
        return !(branch.messageTypeExclude ?? ['global']).includes(message.messageType)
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
        let matched = false

        for (let i = listeners.length - 1; i >= 0; i--) {
            const listener = listeners[i]
            // === Check options ===
            // Check content
            let allowByContent = false
            {
                if (listener.options.chatPreset !== undefined) allowByContent = this.matchesChatPreset(listener.options, inputText)
                else if (!listener.options.text) allowByContent = true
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
                if (Array.isArray(listener.options.messageType)) { // Explicit allowlist, including an empty one.
                    if (listener.options.messageType.includes(message.type)) allowByType = true
                } else { // Analyze only messageTypeExclude
                    if (!(listener.options.messageTypeExclude ?? ['global']).includes(message.type)) allowByType = true
                }
            }

            if (allowByContent && allowByMess && allowByType) {
                const handled = listener.resolve({
                    heardText: inputText,
                    sourceName: message.sourceName,
                    messageType: message.type,
                    isClear
                })
                if (handled !== false) matched = true
            }
        }
        return matched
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

    /** Clears finished container descendants without touching its parent or unrelated sibling state. */
    static clearPathProgress(sequence, pathPrefix) {
        if (!this.isSequenceRunCurrent(sequence.entity, sequence.runToken)) return
        for (const path of sequence.threadTable.getChildPathsFor(pathPrefix)) sequence.threadTable.removePath(path, true)
        const suffix = pathPrefix.join('_')
        for (const key of sequence.entity.getDynamicPropertyIds()) {
            for (const kind of ['fork_', 'merge_', 'cycleCounter_', 'if_', 'chatChoice_']) {
                const prefix = `${dPPrefix}${kind}${suffix}`
                if (key === prefix || key.startsWith(prefix + '_')) sDP(sequence.entity, key, undefined)
            }
        }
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
            const forkStatePrefix = dPPrefix + 'fork_'
            const ifStatePrefix = dPPrefix + 'if_'
            const chatChoiceStatePrefix = dPPrefix + 'chatChoice_'
            e.getDynamicPropertyIds().forEach(element => {
                if (element.startsWith(cycleCounterPrefix) || element.startsWith(mergeStatePrefix)
                    || element.startsWith(forkStatePrefix) || element.startsWith(ifStatePrefix)
                    || element.startsWith(chatChoiceStatePrefix)) e.sDP(element, undefined)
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
        if (id && Object.prototype.hasOwnProperty.call(sequences, id)) {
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
        if (!e || !(e instanceof Entity) || !e.isValid) {
            console.error(`runSequence: Invalid entity provided`)
            return
        }
        if (!seqId || typeof seqId !== 'string') {
            console.error(`runSequence: Cannot launch a sequence, no id (or invalid id) provided`)
            return
        }
        // Do the provided sequence exists?
        if (!Object.prototype.hasOwnProperty.call(sequences, seqId)) {
            console.error(`runSequence: Trying to run a non-existent sequence ${seqId}`)
            return
        }
        if (!options || typeof options !== 'object') options = { mode: 'auto', allowOverride: false }
        const definition = sequences[seqId]
        if (!definition?.head || !validateSequenceBody(definition.body, 'body', seqId)) return
        const canBeAppliedOn = definition.head.canBeAppliedOn
        if (canBeAppliedOn && !canBeAppliedOn.includes(e.typeId)) {
            console.warn(`Trying to apply sequence ${seqId} to an inappropriate entity ${e.typeId}. Allowed: ${canBeAppliedOn.join(', ')}`)
            return
        }
        if (options.startPath !== undefined && (!Array.isArray(options.startPath)
            || options.startPath.length === 0 || !new Path({ body: definition.body, id: seqId }, options.startPath).isValid)) {
            console.error(`runSequence: Invalid start path for sequence ${seqId}`)
            return
        }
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

        if (options.mode === 'clear') this.clearSequence(e)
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
                responce = 'doNotClearSequenceData'
            } finally {
                const session = this.runSessions.get(e.id)
                if (responce !== 'doNotClearSequenceData' && session?.token === runToken && session?.active) {
                    // Wait for ALL still-active threads to settle before clearing sequence data.
                    // await:false sub-threads keep running after the root threads finish, and a running
                    // thread can spawn more of them, so keep waiting until none are left.
                    // Note: we await currentExecution; calling thread.run() again would start a
                    // SECOND execution on top of the suspended one.
                    while (seq.activeThreads.length > 0) {
                        const results = await Promise.all(seq.activeThreads.map(thread => thread.currentExecution))
                        if (results.includes('doNotClearSequenceData')) {
                            responce = 'doNotClearSequenceData'
                            break
                        }
                    }
                    if (responce !== 'doNotClearSequenceData' && !seq.preserveProgress
                        && this.isSequenceRunCurrent(e, runToken)) this.clearSequence(e)
                }
                else if (session?.token === runToken && !session.active) this.runSessions.delete(e.id)
                if (responce === 'doNotClearSequenceData' && this.runSessions.get(e.id)?.token === runToken) {
                    this.suspendSequenceRun(e)
                }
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
        return this.runSequence(e, currentSeqId, { mode: 'auto' })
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
            const savedTable = this.#load()
            this.hub = savedTable ?? NPCManager.ThreadTable.getNewThreadTable()
            if (savedTable === undefined || savedTable === null) this.#save()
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
        if (!Object.prototype.hasOwnProperty.call(elementsRegistry, element.type)) {
            console.warn(`[SequenceCheckWarning]: Element type '${element.type}' at ${elementPath} in sequence ${sequenceId} is not registered in elementsRegistry`)
            return false
        }
        if (['subsequence', 'merge', 'cycle'].includes(element.type) && !Array.isArray(element.sequence)) {
            console.warn(`[SequenceCheckWarning]: Missing sequence array at ${elementPath} in ${sequenceId}`)
            return false
        }
        if (element.type === 'cycle' && element.repeatTimes !== undefined && element.repeatTimes !== null
            && (!Number.isInteger(element.repeatTimes) || element.repeatTimes < 0)) {
            console.warn(`[SequenceCheckWarning]: Invalid cycle repeatTimes at ${elementPath} in ${sequenceId}`)
            return false
        }
        if (element.type === 'expectChatMessage' && element.chatPreset !== undefined
            && !NPCManager.isValidChatPresetMatcher(element)) {
            console.warn(`[SequenceCheckWarning]: Invalid chatPreset matcher at ${elementPath} in sequence ${sequenceId}`)
            return false
        }
        if (element.type === 'chatChoice') {
            const messageTypes = ['local', 'global', 'shout', 'whisper', 'action']
            if (!Array.isArray(element.elements) || element.elements.length === 0
                || element.delayTicks !== undefined && (!Number.isSafeInteger(element.delayTicks) || element.delayTicks < 0)
                || ['retryOnElse', 'retry', 'isMessed', 'is_messed', 'messageType', 'messageTypeExclude', 'ignoreCase', 'trim', 'delaySeconds']
                    .some(key => Object.prototype.hasOwnProperty.call(element, key))) {
                console.warn(`[SequenceCheckWarning]: Invalid chatChoice options at ${elementPath} in sequence ${sequenceId}`)
                return false
            }
            if (element.timer !== undefined) {
                const timer = element.timer
                if (!timer || typeof timer !== 'object' || Array.isArray(timer)
                    || !Number.isSafeInteger(timer.delay) || timer.delay <= 0
                    || timer.repeat !== undefined && typeof timer.repeat !== 'boolean'
                    || !Array.isArray(timer.elements)
                    || Object.keys(timer).some(key => !['delay', 'repeat', 'elements'].includes(key))) {
                    console.warn(`[SequenceCheckWarning]: Invalid chatChoice timer at ${elementPath} in sequence ${sequenceId}`)
                    return false
                }
                if (!validateSequenceBody(timer.elements, `${elementPath}.timer.elements`, sequenceId)) return false
            }
            for (let branchIndex = 0; branchIndex < element.elements.length; branchIndex++) {
                const branch = element.elements[branchIndex]
                const branchPath = `${elementPath}.elements[${branchIndex}]`
                if (!branch || typeof branch !== 'object' || Array.isArray(branch)) {
                    console.warn(`[SequenceCheckWarning]: Invalid chatChoice branch at ${branchPath} in sequence ${sequenceId}`)
                    return false
                }
                const isElse = Object.prototype.hasOwnProperty.call(branch, 'else')
                if (isElse) {
                    if (branchIndex === 0 || branchIndex !== element.elements.length - 1
                        || !elementsRegistry.chatChoice.validateBranchOptions(branch, ['else'], messageTypes)
                        || !Array.isArray(branch.else)) {
                        console.warn(`[SequenceCheckWarning]: Expected final { else } after a when/then branch at ${branchPath} in sequence ${sequenceId}`)
                        return false
                    }
                } else {
                    if (!Object.prototype.hasOwnProperty.call(branch, 'when')
                        || !Object.prototype.hasOwnProperty.call(branch, 'then') || !Array.isArray(branch.then)
                        || !branch.when || typeof branch.when !== 'object' || Array.isArray(branch.when)) {
                        console.warn(`[SequenceCheckWarning]: Expected { when, then } at ${branchPath} in sequence ${sequenceId}`)
                        return false
                    }
                    if (!elementsRegistry.chatChoice.validateBranchOptions(branch, ['when', 'then'], messageTypes)) {
                        console.warn(`[SequenceCheckWarning]: Invalid chatChoice branch options at ${branchPath} in sequence ${sequenceId}`)
                        return false
                    }
                    const when = branch.when
                    const mode = when.mode ?? 'includes'
                    const alternatives = Array.isArray(when.text) ? when.text : [when.text]
                    if (Object.keys(when).some(key => !['text', 'mode', 'chatPreset', 'isMessed'].includes(key))
                        || when.isMessed !== undefined && !['any', 'clear', 'messed'].includes(when.isMessed)
                        || when.chatPreset !== undefined && !NPCManager.isValidChatPresetMatcher(when)
                        || !['equal', 'includes', 'notEqual', 'notIncludes', 'any'].includes(mode)
                        || when.text !== undefined && (alternatives.length === 0
                            || alternatives.some(value => typeof value !== 'string'))) {
                        console.warn(`[SequenceCheckWarning]: Invalid chatChoice matcher at ${branchPath} in sequence ${sequenceId}`)
                        return false
                    }
                }
                if (!validateSequenceBody(isElse ? branch.else : branch.then,
                    `${branchPath}.${isElse ? 'else' : 'then'}`, sequenceId)) return false
            }
        }
        if (element.type === 'if') {
            if (!Array.isArray(element.elements) || element.elements.length === 0) {
                console.warn(`[SequenceCheckWarning]: If at ${elementPath} in sequence ${sequenceId} must contain an if branch`)
                return false
            }
            for (let branchIndex = 0; branchIndex < element.elements.length; branchIndex++) {
                const branch = element.elements[branchIndex]
                const branchPath = `${elementPath}.elements[${branchIndex}]`
                if (!branch || typeof branch !== 'object' || Array.isArray(branch)) {
                    console.warn(`[SequenceCheckWarning]: Invalid if branch at ${branchPath} in sequence ${sequenceId}`)
                    return false
                }
                const branchKeys = Object.keys(branch)
                const isElse = Object.prototype.hasOwnProperty.call(branch, 'else')
                const predicateKey = branchIndex === 0 ? 'if' : 'elseIf'
                const isValid = isElse
                    ? branchIndex > 0 && branchIndex === element.elements.length - 1
                    && branchKeys.length === 1 && Array.isArray(branch.else)
                    : branchKeys.length === 2 && Object.prototype.hasOwnProperty.call(branch, predicateKey)
                    && typeof branch[predicateKey] === 'function'
                    && Object.prototype.hasOwnProperty.call(branch, 'then') && Array.isArray(branch.then)
                if (!isValid) {
                    console.warn(`[SequenceCheckWarning]: Expected first { if, then }, ordered { elseIf, then }, or final { else } at ${branchPath} in sequence ${sequenceId}`)
                    return false
                }
                if (!validateSequenceBody(isElse ? branch.else : branch.then,
                    `${branchPath}.${isElse ? 'else' : 'then'}`, sequenceId)) return false
            }
        }
        if (element.type === 'fork') {
            if (!Array.isArray(element.elements) || element.elements.length === 0) {
                console.warn(`[SequenceCheckWarning]: Fork at ${elementPath} in sequence ${sequenceId} must contain at least one option`)
                return false
            }
            for (let optionIndex = 0; optionIndex < element.elements.length; optionIndex++) {
                const option = element.elements[optionIndex]
                if (!option || !Array.isArray(option.trigger) || !Array.isArray(option.then)) {
                    console.warn(`[SequenceCheckWarning]: Fork option ${optionIndex} at ${elementPath} in sequence ${sequenceId} must have trigger and then arrays`)
                    return false
                }
                if (!validateSequenceBody(option.trigger, `${elementPath}.elements[${optionIndex}].trigger`, sequenceId)
                    || !validateSequenceBody(option.then, `${elementPath}.elements[${optionIndex}].then`, sequenceId)) {
                    return false
                }
            }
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
        if (!seq || typeof seq !== 'object' || !seq.head || typeof seq.head !== 'object') {
            warn(`Invalid sequence or head in ${key}`)
            delete sequences[key]
            continue
        }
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

        if (!Array.isArray(seq.body)) {
            warn(`Body is not an array in ${key}`)
            delete sequences[key]
            continue
        }

        // Add ID
        seq.head.id = key

        // Head details
        if (!seq.head.baitBlockId && seq.body.some(element => element?.type === 'goto')) {
            warn(`Goto exist in ${key}, but there is no baitBlockId given`)
        }

        // Body details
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
 * Resolves an encoded fork branch path to its virtual body array.
 * Fork layout is [...forkPath, optionIndex, phaseIndex, ...bodyPath],
 * where phaseIndex 0 is trigger and 1 is then.
 * @param {SequenceArrayElement[]} body
 * @param {PathArray} targetPath
 * @param {PathArray} [currentPath=[]]
 * @returns {{rootPath: PathArray, body: SequenceArrayElement[]}|undefined}
 */
function getForkBodyForPath(body, targetPath, currentPath = []) {
    for (const { element, path: elementPath } of walkSequence(body, currentPath)) {

        if (element.type === 'fork') {
            for (let optionIndex = 0; optionIndex < element.elements.length; optionIndex++) {
                for (const [phaseIndex, phase] of ['trigger', 'then'].entries()) {
                    const branchRootPath = [...elementPath, optionIndex, phaseIndex]
                    const pathIsWithinBranch = branchRootPath.length <= targetPath.length
                        && branchRootPath.every((value, pathIndex) => value === targetPath[pathIndex])
                    if (pathIsWithinBranch) {
                        return {
                            rootPath: branchRootPath,
                            body: element.elements[optionIndex][phase]
                        }
                    }
                }
            }
        }
    }
}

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

        if (element.type === 'if' || element.type === 'chatChoice') {
            // Branch bodies share the same numeric layout, including the final else body.
            const branches = element.elements.map(branch => ({
                type: 'subsequence',
                sequence: Object.prototype.hasOwnProperty.call(branch, 'else') ? branch.else : branch.then
            }))
            if (element.type === 'chatChoice' && element.timer) {
                // Appending the timer preserves all existing response branch paths.
                branches.push({ type: 'subsequence', sequence: element.timer.elements })
            }
            yield* walkSequence(branches, path)
        }

        if (element.type === 'fork') {
            // Virtual option and phase containers retain numeric paths used by ThreadTable.
            const options = element.elements.map(option => ({
                type: 'subsequence',
                sequence: [
                    { type: 'subsequence', sequence: option.trigger },
                    { type: 'subsequence', sequence: option.then }
                ]
            }))
            yield* walkSequence(options, path)
        }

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