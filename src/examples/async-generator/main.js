const wait = (ms) => new Promise((done) => setTimeout(done, ms))

async function* loadPages() {
  for (let page = 1; page <= 2; page++) {
    await wait(200)
    yield 'page ' + page
  }
}

for await (const page of loadPages()) {
  console.log(page, 'arrived')
}
console.log('all pages are here')
