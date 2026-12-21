const wait = (ms) => new Promise((done) => setTimeout(done, ms))

console.log('start')
setTimeout(() => console.log('timer'), 50)

await wait(100)
console.log('after 100 ms')

const sum = 1 + await Promise.resolve(2)
console.log(sum)
