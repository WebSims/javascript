const visitors = ["Ana", "Sam", "Ana"]

const names = new Set()
const visits = new Map()

for (const name of visitors) {
  names.add(name)
  const count = visits.get(name) ?? 0
  visits.set(name, count + 1)
}

const people = names.size
const anaVisits = visits.get("Ana")
