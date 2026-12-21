// A link that opens the learner's own mail app with a page's address in a new message. No
// address is asked for and nothing is sent from here.
export const getMailLink = (url: string) => {
    const subject = 'WebSims JS: open this on a computer'
    const body = `Open this link on a computer:\n${url}`
    return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}
