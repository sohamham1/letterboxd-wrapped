import JSZip from 'jszip'
import Papa from 'papaparse'
import { WRAPPED_YEAR } from './wrappedYear.js'

const parse = text => Papa.parse(text, { header: true, skipEmptyLines: 'greedy', transformHeader: h => h.trim() })
const clean = value => String(value || '').trim()
const dateValid = value => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
    const date = new Date(value + 'T00:00:00Z')
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}
export async function inspectExport(file) {
    let zip
    try { zip = await JSZip.loadAsync(file) }
    catch { throw new Error('That ZIP could not be opened. Try a fresh Letterboxd export or select diary.csv.') }
    const find = name => zip.file(name) || zip.file(new RegExp('(^|/)' + name.replace('.', '\\.') + '$', 'i')).find(f => !f.name.startsWith('__MACOSX/'))
    const diary = find('diary.csv')
    if (!diary) throw new Error('No diary.csv found in this ZIP. Select your Letterboxd export or extracted diary.csv.')
    const parsed = parse(await diary.async('text'))
    if (parsed.errors.length || !parsed.meta.fields?.includes('Name') || !parsed.meta.fields?.some(f => f === 'Watched Date' || f === 'Date')) {
        throw new Error('This is not a valid Letterboxd diary.csv. Please use the original export.')
    }
    const entries = parsed.data.map((row, index) => {
        const watched = clean(row['Watched Date'] || row.Date)
        const rating = clean(row.Rating)
        if (!clean(row.Name) || !dateValid(watched)) throw new Error('Invalid film or watch date on diary row ' + (index + 2) + '. Try a fresh export.')
        if (rating && (!Number.isFinite(Number(rating)) || Number(rating) < 0.5 || Number(rating) > 5 || !Number.isInteger(Number(rating) * 2))) {
            throw new Error('Invalid rating on diary row ' + (index + 2) + '. Try a fresh export.')
        }
        return {film_name: clean(row.Name), film_year: row.Year, watched_date: watched, rating: rating ? Number(rating) * 2 : null, rewatch: row.Rewatch === 'Yes', letterboxd_uri: row['Letterboxd URI']}
    })
    const counts = {}
    for (const entry of entries) {
        const year = Number(entry.watched_date.slice(0, 4))
        if (year >= 2020 && year <= WRAPPED_YEAR) counts[year] = (counts[year] || 0) + 1
    }
    const years = Object.keys(counts).map(Number).sort((a,b) => b-a)
    if (!years.length) throw new Error('No diary entries between 2020 and ' + WRAPPED_YEAR + '. Export a diary with logged films.')
    let username = 'user', realName = '', profileWarning = ''
    const profile = find('profile.csv')
    if (profile) {
        const p = parse(await profile.async('text'))
        const row = p.data[0]
        if (p.errors.length || !row || !p.meta.fields?.includes('Username') || !/^[\w-]{1,64}$/.test(clean(row.Username))) {
            profileWarning = 'Could not read your profile. You can still enter a display name below.'
        } else {
            username = clean(row.Username)
            realName = [clean(row['Given Name']), clean(row['Family Name'])].filter(Boolean).join(' ').slice(0,60)
        }
    }
    return { entries, username, realName, profileWarning, counts, years, selectedYear: years[0], hasProfile: Boolean(profile) }
}
export function greetingName(data) {
    return clean(data?.real_name) || (!['user','anonymous',''].includes(clean(data?.username).toLowerCase()) ? clean(data.username) : '')
}
