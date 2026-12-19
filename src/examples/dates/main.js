const start = new Date(2024, 0, 29)
const end = new Date(2024, 2, 1)

const msPerDay = 1000 * 60 * 60 * 24
const days = Math.round((end - start) / msPerDay)

const next = new Date(start)
next.setDate(next.getDate() + 3)

const month = next.getMonth() + 1
const isLater = next > start
