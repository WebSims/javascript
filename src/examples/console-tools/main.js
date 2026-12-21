const pets = [
  { name: 'Milo', kind: 'cat', age: 3 },
  { name: 'Rex', kind: 'dog', age: 7 },
]
console.table(pets)

console.group('Older than 5')
for (const pet of pets) {
  console.count('checked')
  if (pet.age > 5) console.log(pet.name)
}
console.groupEnd()
console.assert(pets.length > 2, 'expected more pets')
