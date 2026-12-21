function divide(a, b) {
  if (b === 0) {
    throw new Error("Cannot divide by zero")
  }
  return a / b
}

let answer = 0
let message = "all good"

try {
  answer = divide(10, 2)
  answer = divide(answer, 0)
  message = "never reached"
} catch (error) {
  message = error.message
} finally {
  console.log(message)
}

console.log(answer)
