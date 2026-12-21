const make = (item, ms) =>
  new Promise((done) => setTimeout(done, ms, item))

const orders = [make('bread', 300), make('tea', 100), 'water']

for await (const order of orders) {
  console.log(order, 'is ready')
}
console.log('all served')
