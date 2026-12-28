import './export_data.test.mjs'
import assert from 'node:assert/strict'
import { chromium, webkit, devices } from 'playwright'
import JSZip from 'jszip'
import { mockUserData } from '../frontend/src/data/mockData.js'

const base = process.env.SMOKE_URL || 'http://127.0.0.1:4173'
const cases = [
    ['desktop 800x828', chromium, {viewport: {width: 800, height: 828}}],
    ['compact Android', chromium, { ...devices['Pixel 5'], viewport: { width: 320, height: 568 } }],
    ['Android Chrome', chromium, devices['Pixel 7']],
    ['iPhone Safari (WebKit)', webkit, devices['iPhone 13']],
]
const makeWrapped = (year, identity = {}) => ({
    ...mockUserData, year, username: identity.username || 'user', real_name: identity.real_name || '',
    stats: { ...mockUserData.stats, totalFilms: 127, totalHours: 254 },
    narrative: [{ title: 'The First Frame', movieTitle: 'Anora', month: 'January', description: 'Your first film of the year.' }],
    activityData: [{ date: `${year}-01-01`, count: 1, movies: ['Anora'] }],
    watchStreaks: { longestStreak: 3, startDate: `${year}-01-01`, endDate: `${year}-01-03` },
    dayOfWeek: { favoriteDay: 'Wednesday', favoriteDayCount: 28, breakdown: ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].map((day,i)=>({day,count:i===2?28:14})) },
})

async function assertFits(page, selector, label) {
    const { left, right, vw } = await page.locator(selector).first().evaluate(el => {
        const r = el.getBoundingClientRect()
        return { left: r.left, right: r.right, vw: document.documentElement.clientWidth }
    })
    assert(left >= -2 && right <= vw + 2, `${label}: ${selector} overflows ${left}..${right} of ${vw}`)
}

for (const [label, engine, settings] of cases) {
    const browser = await engine.launch({headless: true})
    try {
        const context = await browser.newContext({ ...settings, acceptDownloads: true, reducedMotion: 'reduce' })
        const page = await context.newPage()
        const errors = []
        let identity = {}
        page.on('pageerror', error => errors.push(error.message))
        await page.route('**/*', async route => {
            const url = new URL(route.request().url())
            if (url.origin !== new URL(base).origin) return route.abort()
            if (url.pathname.endsWith('/process/year')) {
                const { year } = route.request().postDataJSON()
                return route.fulfill({ json: { wrapped: makeWrapped(year, identity) } })
            }
            if (url.pathname.endsWith('/process')) {
                const payload = route.request().postDataJSON()
                assert(payload.entries.length > 0, 'parsed CSV/sample entries must be sent')
                identity = payload
                return route.fulfill({ json: { sessionId: 'test-session', defaultYear: 2026, availableYears: [2025, 2026], wrapped: makeWrapped(2026, identity) } })
            }
            if (url.pathname.startsWith('/api/')) return route.fulfill({ json: {} })
            return route.continue()
        })
        await page.goto(base)
        const launch = page.getByRole('button', { name: 'Generate My Wrapped', exact: true })
        await launch.waitFor()
        await assertFits(page, '.landing__title', label)
        assert((await launch.boundingBox()).height >= 44)
        await launch.click()
        const dialog = page.getByRole('dialog')
        await dialog.waitFor()
        assert(await dialog.getByLabel('Choose ZIP or diary.csv', {exact: true}).isVisible())
        assert(await dialog.locator('details').evaluate(el => !el.open))
        await assertFits(page, '.upload-modal-content', label)
        await dialog.locator('summary').click()
        assert(await dialog.locator('details').evaluate(el => el.open))
        await dialog.locator('summary').click()
        // Click the outer blank padding (not just the text) and require a real filechooser event.
        const zone = dialog.locator('#export-dropzone')
        const [badPicker] = await Promise.all([
            page.waitForEvent('filechooser', {timeout: 5000}),
            zone.click({position: {x: 8, y: 8}}),
        ])
        assert(badPicker.isMultiple())
        await badPicker.setFiles({ name: 'wrong.csv', mimeType: 'text/csv', buffer: Buffer.from('foo\nbar') })
        await dialog.getByRole('alert').waitFor()
        await dialog.getByRole('button', {name:'Close upload dialog'}).click()
        await dialog.waitFor({state: 'hidden'})
        await launch.click()
        // A direct touch/tap (or desktop click) must launch the native picker.
        const [zipPicker] = await Promise.all([
            page.waitForEvent('filechooser', {timeout: 5000}),
            settings.hasTouch ? zone.tap() : zone.click(),
        ])
        const zip = new JSZip()
        zip.file('diary.csv', 'Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date\n2026-01-01,Anora,2024,https://letterboxd.com/film/anora/,4.5,No,,2026-01-01\n')
        await zipPicker.setFiles({name: 'export.zip', mimeType: 'application/zip', buffer: await zip.generateAsync({type: 'nodebuffer'})})
        await dialog.getByText('✓ export.zip', {exact: true}).waitFor()
        await dialog.getByText('1 diary entry for 2026 · 1 year available').waitFor()
        const [csvPicker] = await Promise.all([
            page.waitForEvent('filechooser', {timeout: 5000}),
            dialog.getByLabel('Choose another file', {exact:true}).click(),
        ])
        await csvPicker.setFiles([
            { name: 'diary(1).csv', mimeType: 'text/csv', buffer: Buffer.from('Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date\n2026-01-01,Anora,2024,https://letterboxd.com/film/anora/,4.5,No,,2026-01-01\n') },
        ])
        await dialog.getByText('✓ diary(1).csv', {exact: true}).waitFor()
        const [profilePicker] = await Promise.all([
            page.waitForEvent('filechooser', {timeout: 5000}),
            dialog.getByLabel('Add profile.csv', {exact:true}).click(),
        ])
        await profilePicker.setFiles([
            { name: 'profile(1).csv', mimeType: 'text/csv', buffer: Buffer.from('Date Joined,Username,Given Name,Family Name,Email,Location,Website,Bio\n2020-01-01,mobile_qa,Mobile,QA,,,,\n') },
        ])
        await dialog.getByText('Letterboxd profile: @mobile_qa').waitFor()
        assert.equal(await dialog.getByLabel('What should we call you?').inputValue(), 'Mobile QA')
        await dialog.getByLabel('What should we call you?').fill('Film Fan')
        await dialog.getByRole('button', { name: /Generate My Wrapped/ }).click()
        await page.getByText('Your 2026 in Film', { exact: true }).waitFor({ timeout: 20000 })
        await page.getByRole('heading', {name:'Hey, Film Fan'}).waitFor()
        assert.equal(identity.username, 'mobile_qa')
        assert.equal(identity.real_name, 'Film Fan')
        for (const selector of ['.wrapped__hero-content','.wrapped__stat-card--films','.activity-heatmap','.wrapped__end-content','.wrapped__share-panel','.wrapped__day-card']) {
            await assertFits(page, selector, label)
        }
        const heatmapDate = page.getByRole('button', {name: /Jan 1, 2026: 1 films watched/})
        await heatmapDate.click()
        await page.locator('.heatmap-selected-info').getByText('Anora', { exact: true }).waitFor()
        const downloadButton = page.getByRole('button', {name:'Download Wrapped Card'})
        await downloadButton.scrollIntoViewIfNeeded()
        assert((await downloadButton.boundingBox()).height >= 44)
        assert((await page.getByRole('link', {name:'Post on X'}).getAttribute('href')).includes('2026'))
        // Render the card; inspect actual desktop-Chromium download event.
        if (engine === chromium) {
            const download = page.waitForEvent('download', {timeout: 20000})
            await downloadButton.click()
            const file = await download
            assert(file.suggestedFilename().endsWith('.png'))
        }
        await page.getByRole('button',{name:'2025',exact:true}).click()
        await page.getByText('Your 2025 in Film',{exact:true}).waitFor({timeout:20000})
        await page.getByRole('heading',{name:'Hey, Film Fan'}).waitFor()
        await page.getByRole('button',{name:'Generate another Wrapped'}).click()
        await launch.waitFor()
        assert.deepEqual(errors, [])
        console.log('PASS', label)
    } finally { await browser.close() }
}
