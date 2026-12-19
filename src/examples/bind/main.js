const user = {
  name: "Ana",
  greet(word) {
    return word + ", " + this.name
  }
}

const greet = user.greet
const bound = greet.bind(user)
const hello = bound("Hello")

const other = greet.bind({ name: "Bo" }, "Hi")
const hi = other()
