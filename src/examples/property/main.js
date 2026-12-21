const cat = { name: "Milo", age: 3 }

const name = cat.name
cat.age = cat.age + 1
cat.color = "grey"

const key = "age"
const age = cat[key]

const toys = ["ball", "mouse"]
const first = toys[0]
toys[1] = "feather"
cat.toys = toys
