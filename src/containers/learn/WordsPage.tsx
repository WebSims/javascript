import React, { useRef, useState } from 'react'
import { Link } from 'react-router'
import { CheckIcon, MapIcon, SearchIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import MainLayout from '@/layouts/MainLayout'
import RichText from '@/components/learn/RichText'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useScrollPlace } from '@/hooks/useScrollPlace'
import { UNITS, getLessonNumber } from '@/lessons/lessons'
import { useProgress } from '@/lessons/progress'
import { ALL_WORDS, TaughtWord, Word, findWords, getWords } from '@/lessons/words'

const WordRow: React.FC<{ word: Word }> = ({ word }) => (
    <div className='py-2 sm:flex sm:gap-4'>
        <dt className='shrink-0 font-code text-sm font-semibold text-slate-950 sm:w-40'>{word.name}</dt>
        <dd className='text-sm leading-relaxed text-slate-700'><RichText text={word.means} /></dd>
    </div>
)

const LessonLink: React.FC<{ id: string, title: string, isDone: boolean }> = ({ id, title, isDone }) => (
    <Link to={`/learn/${id}`} className='inline-flex items-center gap-1.5 rounded-sm text-xs font-semibold uppercase tracking-wide text-blue-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-blue-300'>
        {isDone && <CheckIcon aria-label='Done' className='size-3.5 text-emerald-600' strokeWidth={3} />}
        Lesson {getLessonNumber(id)}: {title}
    </Link>
)

// Every word the lessons teach for what they first call boxes, lists and details: the words
// of books, error messages and other programmers. By unit and lesson, or the ones a search finds.
const WordsPage: React.FC = () => {
    usePageTitle('Words programmers use', 'Lessons')
    const scrollRef = useRef<HTMLDivElement>(null)
    useScrollPlace(scrollRef)
    const { progress } = useProgress()
    const [search, setSearch] = useState('')
    const found: TaughtWord[] = findWords(search)
    const isSearching = search.trim() !== ''

    const allLessons = (
        <Button asChild variant='outline' size='sm'>
            <Link to='/learn'>
                <MapIcon aria-hidden='true' />
                All lessons
            </Link>
        </Button>
    )

    return (
        <MainLayout headerActions={allLessons}>
            <div ref={scrollRef} className='h-full overflow-y-auto bg-slate-100 bg-[radial-gradient(circle,#cbd5e1_1px,transparent_1.5px)] bg-size-[28px_28px]'>
                <main className='mx-auto max-w-2xl px-4 pb-16 pt-8 lg:pt-12'>
                    <h1 className='text-3xl font-bold tracking-tight text-slate-950'>Words programmers use</h1>
                    <p className='mt-2 text-base leading-relaxed text-slate-600'>
                        The lessons say box, list and detail. Books, error messages and other programmers say variable, array and property.
                        Here are all {ALL_WORDS.length} words of the lessons, each in plain words.
                    </p>

                    <label className='mt-5 flex h-11 items-center gap-2 rounded-xl border-2 border-slate-200 bg-white px-3 focus-within:border-blue-400'>
                        <SearchIcon aria-hidden='true' className='size-4 shrink-0 text-slate-400' />
                        <span className='sr-only'>Find a word</span>
                        <input
                            type='search'
                            value={search}
                            onChange={event => setSearch(event.target.value)}
                            placeholder='Find a word, like "argument"'
                            className='min-w-0 flex-1 bg-transparent text-base text-slate-900 outline-none placeholder:text-slate-400'
                        />
                    </label>

                    {isSearching ? (
                        <section aria-label='Words found' aria-live='polite' className='mt-5 rounded-2xl border border-slate-200 bg-white px-4 py-2 shadow-sm'>
                            {found.length === 0 && <p className='py-3 text-sm text-slate-600'>No word of the lessons matches "{search.trim()}".</p>}
                            <dl className='divide-y divide-slate-100'>
                                {found.map(word => (
                                    <div key={word.name} className='pb-2'>
                                        <WordRow word={word} />
                                        <LessonLink id={word.lesson.id} title={word.lesson.title} isDone={!!progress[word.lesson.id]?.done} />
                                    </div>
                                ))}
                            </dl>
                        </section>
                    ) : UNITS.map((unit, unitIndex) => (
                        <section key={unit.id} aria-label={`Unit ${unitIndex + 1}: ${unit.title}`} className='mt-6'>
                            <h2 className='rounded-t-2xl bg-slate-900 px-4 py-2.5 text-white'>
                                <span className='block text-[11px] font-semibold uppercase tracking-wide text-sky-300'>Unit {unitIndex + 1}</span>
                                <span className='block text-lg font-bold leading-tight tracking-tight'>{unit.title}</span>
                            </h2>
                            <div className='divide-y divide-slate-200 rounded-b-2xl border border-t-0 border-slate-200 bg-white shadow-sm'>
                                {unit.lessons.map(lesson => (
                                    <div key={lesson.id} className='px-4 pb-1 pt-3'>
                                        <LessonLink id={lesson.id} title={lesson.title} isDone={!!progress[lesson.id]?.done} />
                                        <dl className='mt-1 divide-y divide-slate-100'>
                                            {getWords(lesson.id).map(word => <WordRow key={word.name} word={word} />)}
                                        </dl>
                                    </div>
                                ))}
                            </div>
                        </section>
                    ))}
                </main>
            </div>
        </MainLayout>
    )
}

export default WordsPage
