import gsap from 'gsap'
import { isMotionReduced } from '@/components/stage/motion'

// Tailwind reads these names here, so the pieces can be made outside React.
const COLORS = ['bg-amber-400', 'bg-sky-400', 'bg-rose-400', 'bg-emerald-400', 'bg-violet-400', 'bg-blue-600']
const SHAPES = ['h-2 w-2 rounded-full', 'h-2.5 w-1.5 rounded-xs', 'h-1.5 w-3 rounded-xs']

// Throws a burst of paper pieces up from the middle of an element. They fall and are taken away.
export const throwConfetti = (from: Element | null, pieces = 36) => {
    if (!from || isMotionReduced()) return
    const box = from.getBoundingClientRect()
    const layer = document.createElement('div')
    layer.className = 'pointer-events-none fixed inset-0 z-[100] overflow-hidden'
    layer.setAttribute('aria-hidden', 'true')
    document.body.appendChild(layer)

    const timeline = gsap.timeline({ onComplete: () => layer.remove() })
    for (let index = 0; index < pieces; index++) {
        const piece = document.createElement('div')
        piece.className = `absolute left-0 top-0 ${COLORS[index % COLORS.length]} ${SHAPES[index % SHAPES.length]}`
        layer.appendChild(piece)
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.2
        const reach = 90 + Math.random() * 170
        const x = box.left + box.width / 2
        const y = box.top + box.height / 2
        gsap.set(piece, { x, y, rotate: Math.random() * 360 })
        timeline
            .to(piece, { x: x + Math.cos(angle) * reach, duration: 1.5, ease: 'power2.out' }, 0)
            .to(piece, { y: y + Math.sin(angle) * reach, duration: 0.5, ease: 'power2.out' }, 0)
            .to(piece, { y: y + 160 + Math.random() * 220, duration: 1, ease: 'power1.in' }, 0.5)
            .to(piece, { rotate: `+=${(Math.random() - 0.5) * 900}`, duration: 1.5, ease: 'none' }, 0)
            .to(piece, { opacity: 0, duration: 0.35 }, 1.15)
    }
}
