const order = {
  item: 'book',
  price: 12,
  secret: 'abc',
  when: new Date(0),
}

const text = JSON.stringify(order, (key, value) =>
  key === 'secret' ? undefined : value)
console.log(text)

const back = JSON.parse(text, (key, value) =>
  key === 'when' ? new Date(value) : value)
console.log(back.when.getUTCFullYear())
