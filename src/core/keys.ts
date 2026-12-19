// The keys of properties that are not plain text keys. This file uses nothing of the engine, so
// the engine and the views can both read it.

// The method that makes an iterator, as code writes its name, and as the key it is kept under
// in an object's properties. A key that starts with '\u0000' is not a text key: for...in and
// Object.keys skip it.
export const ITERATOR_METHOD = '[Symbol.iterator]'
export const ITERATOR_KEY = '\u0000@w:Symbol.iterator'

export const isSymbolKey = (key: string) => key.charCodeAt(0) === 0

// A key as the cards and sentences show it.
export const keyLabel = (key: string) => key === ITERATOR_KEY ? ITERATOR_METHOD : key
