// new makes an object around a plain value.
const plain = 5
const count = new Number(5)
console.log(typeof plain, typeof count)
console.log(count === plain, count + 1)

// Every object counts as true, also this one.
const no = new Boolean(false)
if (no) console.log('runs!')

// Without new you get the plain value.
const age = Number('42')
console.log(typeof age)
