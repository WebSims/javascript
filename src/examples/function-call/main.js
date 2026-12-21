function square(n) {
  return n * n
}

function sumOfSquares(a, b) {
  const first = square(a)
  const second = square(b)
  return first + second
}

const answer = sumOfSquares(3, 4)
