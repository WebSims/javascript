// An array can have places that hold nothing at all.
const seats = ['Ana', , 'Cy']
console.log(seats.length)
console.log(seats[1])

// A write far past the end leaves empty places before it.
seats[5] = 'Fay'
console.log(seats)

// delete empties a place. The length stays the same.
delete seats[0]

// forEach calls the function only for places that hold a value.
seats.forEach(name => console.log(name))
