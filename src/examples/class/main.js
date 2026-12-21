class Animal {
  constructor(name) {
    this.name = name
    this.energy = 5
  }

  eat(amount) {
    this.energy = this.energy + amount
    return this.energy
  }
}

class Dog extends Animal {
  speak() {
    return this.name + " says woof"
  }
}

const rex = new Dog("Rex")
const energy = rex.eat(2)
const sound = rex.speak()
