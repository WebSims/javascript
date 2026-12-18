import { SoundName, SoundPlayer, createSoundPlayer, readSoundSetting } from '@/components/stage/sound'

// What an answer sounds like. The lessons use the stage's own sounds and its sound setting:
// a bright ring for a right answer, two notes down for a wrong one.
const SOUNDS: Record<'right' | 'wrong', SoundName> = {
    right: 'answer',
    wrong: 'close',
}

let player: SoundPlayer | null = null

export const playSound = (name: keyof typeof SOUNDS) => {
    if (!readSoundSetting()) return
    player ??= createSoundPlayer()
    player.play([{ name: SOUNDS[name], at: 0 }])
}
