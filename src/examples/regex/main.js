const text = "Ana: 555-1234, Bo: 555-9876"
const phone = /\d{3}-\d{4}/g

const hasPhone = /\d/.test(text)
const phones = text.match(phone)
const hidden = text.replace(phone, "***-****")
const names = text.match(/[A-Z][a-z]+/g)
const loud = text.replace(/[A-Z][a-z]+/g, name => name.toUpperCase())
