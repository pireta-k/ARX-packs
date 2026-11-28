import { Player, world } from "@minecraft/server"
import { fl } from "../lang/fetchLocalization"
import { ActionFormData } from "@minecraft/server-ui"

/** @typedef {Record<BookId, BookData>} BooksList */
/** @typedef {string} BookId */

/**
 * @typedef {object} BookData
 * @property {string} [bookItemId] - show this book after using this item
 * @property {boolean} [isForeign=false]
 * @property {(this: Book) => void | Promise<void>} [run] - run a function istantly after a book wad opened
 * @property {(this: Book) => void | Promise<void>} [runAfter] - run a function when a book was closed
 */

// A text of a book has localization key book.bookId.text
// book.bookId.title for a title

/** @type {BooksList} */
const booksList = {
    about_ancients: { bookItemId: 'arx:book_about_ancients' },
    marchs_notes: { bookItemId: 'arx:book_about_march' },
    asarocchi_about_tsaskhin: { bookItemId: 'arx:book_about_tsaskhin' },
    asarocchi_diary_i: { bookItemId: 'arx:book_asarocchi_i' },
    asarocchi_diary_ii: { bookItemId: 'arx:book_asarocchi_ii' },
    asarocchi_diary_iii: { bookItemId: 'arx:book_asarocchi_iii' },
    asarocchi_diary_iv: { bookItemId: 'arx:book_asarocchi_iv' },
    asarocchi_diary_v: { bookItemId: 'arx:book_asarocchi_v' },
    asarocchi_diary_vi: { bookItemId: 'arx:book_asarocchi_vi' },
    asarocchi_diary_vii: { bookItemId: 'arx:book_asarocchi_vii' },
    asarocchi_diary_viii: { bookItemId: 'arx:book_asarocchi_viii' },
    asarocchi_diary_ix: { bookItemId: 'arx:book_asarocchi_ix' },
    asarocchi_diary_x: { bookItemId: 'arx:book_asarocchi_x' },
    dext_legend: { bookItemId: 'arx:book_dext' },
    dragon_artifacts_legend: { bookItemId: 'arx:book_dragon_artifacts' },
    golfari_legend: { bookItemId: 'arx:book_golfari' },
    holy_sakura_legend: { bookItemId: 'arx:book_holy_sakura' },
    fallen_god_legend: { bookItemId: 'arx:book_legend_of_fallen_god' },
    mage_notes: { bookItemId: 'arx:book_mage_notes' },
    nameless_paladin_legend: { bookItemId: 'arx:book_nameless_paladin' },
    immortal_eagle_legend: { bookItemId: 'arx:book_of_immortal_eagle' },
    philosophy_about_time: { bookItemId: 'arx:book_philosophy' },
    thoughts_about_gods: { bookItemId: 'arx:book_thinking_about_gods' },
    wandering_puppet_legend: { bookItemId: 'arx:book_wandering_puppet' },
}

class Book {
    #localizationKeys

    /**
     * Create a new book. A book is attached to a player.
     * @param {Player} p 
     * @param {BookId} bookId 
     */
    constructor(p, bookId) {
        if (!(bookId in booksList)) {
            throw new Error('Trying to create a book instance with an invalid ID: ' + bookId)
        }

        const bookData = booksList[bookId]

        this.p = p
        this.id = bookId
        this.#localizationKeys = {
            text: 'book.' + bookId + '.text',
            title: 'book.' + bookId + '.title'
        }
        this.isForeign = bookData.isForeign ?? false
        this.run = bookData.run
        this.runAfter = bookData.runAfter
    }

    /**
     * Show a screen with text
     */
    async show() {
        const loc = this.#localizationKeys
        const text = fl(this.p, loc.text)
        const title = '§l' + fl(this.p, loc.title)

        if (this.run && typeof this.run === 'function') {
            this.run.call(this)
        }

        new ActionFormData()
            .title(title)
            .body(text)
            .show(this.p)
            .then(() => {
                if (this.runAfter && typeof this.runAfter === 'function') {
                    this.runAfter.call(this)
                }
            })
    }
}

world.afterEvents.itemUse.subscribe(async (event) => {
    const p = event.source
    const item = event.itemStack
    if (p instanceof Player) {
        for (const book in booksList) {
            const desiredId = booksList[book]?.bookItemId
            if (desiredId === item.typeId) {
                new Book(p, book).show()
                break
            }
        }
    }
})