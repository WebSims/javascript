const user = { name: "Ana", tags: ["admin"] }

const same = user
const shallow = { ...user }
const deep = structuredClone(user)

same.name = "Bo"
shallow.tags.push("editor")
deep.tags.push("guest")

const locked = Object.freeze({ level: 1 })
locked.level = 2
