// Sentences the voice has made are kept on the device, so that a lesson watched again, or a
// sentence that comes back, is heard at once. The newest are kept: the oldest make room.

export type StoredSound = {
    // one number per sample, 16 bits each: half the room of what the model gives
    samples: Int16Array
    rate: number
}

type Row = StoredSound & { key: string, at: number }

const DATABASE = 'websims-voice'
const TABLE = 'sentences'
// about 70 megabytes of speech at most
const MOST = 600
// how many go at once when the store is full
const ROOM = 100

let opening: Promise<IDBDatabase | null> | null = null

const open = () => {
    opening ??= new Promise<IDBDatabase | null>(resolve => {
        if (typeof indexedDB === 'undefined') return resolve(null)
        try {
            const request = indexedDB.open(DATABASE, 1)
            request.onupgradeneeded = () => {
                request.result.createObjectStore(TABLE, { keyPath: 'key' }).createIndex('at', 'at')
            }
            request.onsuccess = () => resolve(request.result)
            request.onerror = () => resolve(null)
            request.onblocked = () => resolve(null)
        } catch {
            // The browser keeps nothing (a private window can refuse): every sentence is made again.
            resolve(null)
        }
    })
    return opening
}

const done = <Result>(request: IDBRequest<Result>) => new Promise<Result | undefined>(resolve => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => resolve(undefined)
})

// Makes room when the store is full: the sentences that were heard longest ago go.
const trim = async (database: IDBDatabase) => {
    const table = database.transaction(TABLE, 'readwrite').objectStore(TABLE)
    const count = await done(table.count()) ?? 0
    if (count <= MOST) return
    const oldest = await done(table.index('at').getAllKeys(null, count - MOST + ROOM)) ?? []
    for (const key of oldest) table.delete(key)
}

export const readSound = async (key: string): Promise<StoredSound | null> => {
    const database = await open()
    if (!database) return null
    try {
        const table = database.transaction(TABLE, 'readwrite').objectStore(TABLE)
        const row = await done<Row | undefined>(table.get(key))
        if (!row) return null
        // heard again: it stays longer
        table.put({ ...row, at: Date.now() })
        return { samples: row.samples, rate: row.rate }
    } catch {
        return null
    }
}

export const writeSound = async (key: string, sound: StoredSound) => {
    const database = await open()
    if (!database) return
    try {
        const row: Row = { key, at: Date.now(), ...sound }
        await done(database.transaction(TABLE, 'readwrite').objectStore(TABLE).put(row))
        await trim(database)
    } catch {
        // Not kept: the sentence is made again next time.
    }
}

const PEAK = 32767

export const packSamples = (samples: Float32Array) => {
    const packed = new Int16Array(samples.length)
    for (let index = 0; index < samples.length; index++) packed[index] = Math.round(Math.max(-1, Math.min(1, samples[index])) * PEAK)
    return packed
}

export const unpackSamples = (packed: Int16Array) => {
    const samples = new Float32Array(packed.length)
    for (let index = 0; index < packed.length; index++) samples[index] = packed[index] / PEAK
    return samples
}
