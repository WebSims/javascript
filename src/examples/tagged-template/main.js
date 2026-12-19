function mark(texts, ...values) {
  let result = ""
  for (let i = 0; i < values.length; i++) {
    result += texts[i] + "[" + values[i] + "]"
  }
  return result + texts[values.length]
}

const name = "Ana"
const age = 31
const line = mark`${name} is ${age} years old`
const path = String.raw`C:\new\table`
