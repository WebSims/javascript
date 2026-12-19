const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

async function makeTea() {
  console.log('Boil the water')
  await wait(3000)
  console.log('Pour the tea')
  return 'tea'
}

async function breakfast() {
  const drink = await makeTea()
  console.log('Breakfast with ' + drink)
}

breakfast()
console.log('Meanwhile, set the table')
