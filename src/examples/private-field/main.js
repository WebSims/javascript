class Account {
  #balance = 0

  deposit(amount) {
    if (amount > 0) {
      this.#balance = this.#balance + amount
    }
    return this.#balance
  }

  get balance() {
    return this.#balance
  }
}

const account = new Account()
account.deposit(50)
account.deposit(-5)
const money = account.balance
