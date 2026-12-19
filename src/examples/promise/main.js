const order = new Promise(resolve => {
  setTimeout(() => {
    resolve('pizza')
  }, 2000)
})

order
  .then(food => {
    console.log('Here is your ' + food)
    return 'Thanks!'
  })
  .then(reply => {
    console.log(reply)
  })

console.log('Waiting for the order...')
