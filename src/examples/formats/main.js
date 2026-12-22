const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const prices = [5, 12.5, 1999]
const tags = prices.map(money.format)

const euros = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' })
const inGerman = euros.format(1999)

const day = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' })
const due = day.format(new Date('2024-03-10'))

const names = new Intl.ListFormat('en', { type: 'conjunction' })
console.log(names.format(['Ana', 'Ben', 'Cy']), 'pay', tags[2], 'by', due)
