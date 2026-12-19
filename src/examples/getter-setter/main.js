class Thermometer {
  celsius = 20

  get fahrenheit() {
    return this.celsius * 9 / 5 + 32
  }

  set fahrenheit(value) {
    this.celsius = (value - 32) * 5 / 9
  }
}

const room = new Thermometer()
const warm = room.fahrenheit
room.fahrenheit = 50
const cold = room.celsius
