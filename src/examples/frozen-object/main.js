const settings = { theme: "dark", volume: 5 }
Object.freeze(settings)

settings.volume = 9
settings.language = "en"

const volume = settings.volume
const frozen = Object.isFrozen(settings)
