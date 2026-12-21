const price = 4
const count = 3
const total = price * count
const withTip = total + total / 4
const each = (total + 3) / count

const isCheap = total < 20
const isMany = count > 5
const buy = isCheap && !isMany
const ask = isMany || total > 10
