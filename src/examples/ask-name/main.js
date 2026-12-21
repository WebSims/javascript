const name = prompt('What is your name?', 'Ana')
const answer = prompt('How old are you?', '20')
const age = Number(answer)

if (confirm('Show your age next year?')) {
  alert(name + ', next year you are ' + (age + 1))
} else {
  alert('Hi ' + name)
}
