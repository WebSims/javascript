const user = {
  name: 'Ana',
  greet() {
    return 'Hi ' + this.name
  },
}

const kept = user.greet()
const greet = user.greet
const lost = greet()
