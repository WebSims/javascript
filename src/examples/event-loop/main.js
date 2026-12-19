console.log('1: the main program starts')

setTimeout(() => {
  console.log('4: a timer runs last')
}, 0)

Promise.resolve('3: a promise job runs next').then(text => {
  console.log(text)
})

console.log('2: the main program ends')
