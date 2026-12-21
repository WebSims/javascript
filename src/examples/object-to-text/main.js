class Money {
  constructor(amount) {
    this.amount = amount
  }

  toString() {
    return "$" + this.amount
  }

  valueOf() {
    return this.amount
  }
}

const price = new Money(5)
const label = `Price: ${price}`
const total = price + 2
