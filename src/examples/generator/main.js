function* countdown(from) {
  let n = from
  while (n > 0) {
    yield n
    n = n - 1
  }
  return 'Liftoff!'
}

const rocket = countdown(2)
const first = rocket.next()
const second = rocket.next()
const last = rocket.next()

for (const n of countdown(2)) {
  console.log(n)
}
