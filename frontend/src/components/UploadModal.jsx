import { useEffect, useRef, useState } from 'react'
import JSZip from 'jszip'
import { inspectExport } from '../utils/exportData'
import { WRAPPED_YEAR } from '../utils/wrappedYear'
import './UploadModal.css'

function UploadModal({ onClose, onFileUpload, onLoadSample }) {
    const [view, setView] = useState('upload')
    const [isDragging, setIsDragging] = useState(false)
    const [selectedFile, setSelectedFile] = useState(null)
    const [summary, setSummary] = useState(null)
    const [fileLabel, setFileLabel] = useState('')
    const [displayName, setDisplayName] = useState('')
    const [statusMessage, setStatusMessage] = useState('')
    const [statusKind, setStatusKind] = useState('info')
    const [showWhy, setShowWhy] = useState(false)
    const [isPreparing, setIsPreparing] = useState(false)
    const dialogRef = useRef(null)
    const selectionId = useRef(0)

    useEffect(() => {
        const previousFocus = document.activeElement
        const previousOverflow = document.body.style.overflow
        document.body.style.overflow = 'hidden'
        dialogRef.current?.focus()
        return () => {
            document.body.style.overflow = previousOverflow
            if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: true })
        }
    }, [])

    const handleDialogKey = (event) => {
        if (event.key === 'Escape') {
            event.preventDefault()
            onClose()
        } else if (event.key === 'Tab') {
            const focusable = Array.from(dialogRef.current?.querySelectorAll('button:not([disabled]), a[href], summary, input:not([disabled])') || [])
                .filter(element => element.getClientRects().length)
            if (!focusable.length) return
            const first = focusable[0], last = focusable[focusable.length - 1]
            if (event.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current)) {
                event.preventDefault()
                last.focus()
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault()
                first.focus()
            }
        }
    }

    const sampleProfiles = [
        {
            id: 'arthouse_sara',
            name: 'Arthouse Sara',
            tagline: 'Deep dramas, foreign classics, and indie gems',
            emoji: '🎨',
            filename: 'arthouse_sara.zip'
        },
        {
            id: 'blockbuster_bob',
            name: 'Blockbuster Bob',
            tagline: 'Action, sci-fi, and high-octane blockbusters',
            emoji: '🍿',
            filename: 'blockbuster_bob.zip'
        },
        {
            id: 'nostalgic_clara',
            name: 'Nostalgic Clara',
            tagline: 'Golden age of cinema: 70s, 80s, and 90s hits',
            emoji: '🎞️',
            filename: 'nostalgic_clara.zip'
        },
        {
            id: 'binge_pat',
            name: 'Binge Watcher Pat',
            tagline: 'High volume watcher: comedies, animation, and fun',
            emoji: '🍕',
            filename: 'binge_pat.zip'
        },
        {
            id: 'critical_tim',
            name: 'Critical Tim',
            tagline: 'Extremely picky critic: tough reviews and low ratings',
            emoji: '🧐',
            filename: 'critical_tim.zip'
        }
    ]

    const handleDragOver = (e) => {
        e.preventDefault()
        setIsDragging(true)
    }

    const handleDragLeave = () => {
        setIsDragging(false)
    }

    const handleDrop = (e) => {
        e.preventDefault()
        setIsDragging(false)
        handleFileSelect(Array.from(e.dataTransfer.files))
    }

    const revealSelection = () => requestAnimationFrame(() => document.getElementById('export-dropzone')?.scrollIntoView({ block: 'nearest' }))

    const handleFileSelect = async (files) => {
        const id = ++selectionId.current
        if (!files.length) return
        setIsPreparing(true)
        setStatusMessage('')
        try {
            const diary = files.find(file => /^diary(?:\s*\(\d+\))?\.csv$/i.test(file.name))
            const profile = files.find(file => /^profile(?:\s*\(\d+\))?\.csv$/i.test(file.name))
            let candidate, label
            const addingProfile = !diary && Boolean(profile && selectedFile)
            if (files.length === 1 && /\.zip$/i.test(files[0].name)) {
                candidate = files[0]
                label = candidate.name
            } else if (diary || addingProfile) {
                const zip = addingProfile ? await JSZip.loadAsync(selectedFile) : new JSZip()
                if (diary) zip.file('diary.csv', await diary.arrayBuffer())
                if (profile) zip.file('profile.csv', await profile.arrayBuffer())
                candidate = new File([await zip.generateAsync({type:'blob'})], 'letterboxd-export.zip', {type:'application/zip'})
                label = [diary?.name || fileLabel, profile?.name].filter(Boolean).join(' + ')
            } else {
                throw new Error(profile ? 'Choose diary.csv first, then add your profile.csv.' : 'Choose your Letterboxd ZIP or diary.csv, not ratings.csv or watched.csv.')
            }
            const info = await inspectExport(candidate)
            if (id !== selectionId.current) return
            setSelectedFile(candidate)
            setSummary(info)
            setFileLabel(label)
            setDisplayName(previous => addingProfile && previous ? previous : info.realName)
            revealSelection()
        } catch (error) {
            if (id !== selectionId.current) return
            setStatusKind('error')
            setStatusMessage(error.message || 'Could not read your export. Try again.')
        } finally {
            if (id === selectionId.current) setIsPreparing(false)
        }
    }

    const handleFileInput = (e) => {
        handleFileSelect(Array.from(e.target.files))
        e.target.value = ''
    }

    const handleUpload = () => {
        if (selectedFile) {
            onFileUpload(selectedFile, { displayName })
        }
    }

    const exportUrl = "https://letterboxd.com/settings/data/"
    const handleCopyLink = async () => {
        try {
            if (navigator.clipboard && window.isSecureContext) {
                await navigator.clipboard.writeText(exportUrl)
                setStatusKind('success')
                setStatusMessage('Link copied. Paste it in your browser.')
                return
            }
            throw new Error('Copy failed')
        } catch {
            setStatusKind('error')
            setStatusMessage('Could not copy the link. If you are on HTTP, copy manually.')
        }
    }
    const handleOpenBrowser = () => {
        window.open(exportUrl, '_blank', 'noopener,noreferrer')
    }

    return (
        <div className="upload-modal-overlay" onClick={onClose}>
            <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="upload-title" tabIndex={-1} className={`upload-modal-content upload-modal-content--${view}`} onKeyDown={handleDialogKey} onClick={(e) => e.stopPropagation()}>
                <button type="button" aria-label="Close upload dialog" className="upload-modal-close" onClick={onClose}>×</button>
                
                {view === 'upload' ? (
                    <>
                        <div className="upload-modal-header">
                            <h2 id="upload-title" className="upload-modal-title">Generate Your Letterboxd Wrapped</h2>
                            <p className="upload-modal-subtitle">Generate your 2026 recap from your export</p>
                            <div className="upload-quick-actions">
                                <button type="button" onClick={() => setView('samples')}>Try a sample</button>
                            </div>
                            {statusMessage && (
                                <p role={statusKind === 'error' ? 'alert' : 'status'} className={`upload-modal-status upload-modal-status--${statusKind}`}>
                                    {statusMessage}
                                </p>
                            )}
                        </div>

                        <div 
                            id="export-dropzone"
                            className={`upload-dropzone ${isDragging ? 'dragging' : ''} ${selectedFile ? 'has-file' : ''}`}
                            onDragOver={handleDragOver}
                            onDragLeave={handleDragLeave}
                            onDrop={handleDrop}
                        >
                            {selectedFile ? (
                                <div className="file-selected">
                                    <div className="file-name">✓ {fileLabel}</div>
                                    <p className="upload-ready" role="status">{summary.counts[summary.selectedYear]} diary {summary.counts[summary.selectedYear] === 1 ? 'entry' : 'entries'} for {summary.selectedYear} · {summary.years.length} {summary.years.length === 1 ? 'year' : 'years'} available</p>
                                    {summary.selectedYear !== WRAPPED_YEAR && <p className="upload-profile-note">No {WRAPPED_YEAR} logs found. We'll show {summary.selectedYear} instead.</p>}
                                    {summary.username !== 'user' ? <p className="upload-profile-note">Letterboxd profile: @{summary.username}</p> : <p className="upload-profile-note">{summary.profileWarning || 'Diary files do not contain your name. Add profile.csv or enter a name.'}</p>}
                                    <label className="upload-name-label" htmlFor="display-name">What should we call you? <span>(optional)</span></label>
                                    <input id="display-name" className="upload-name-input" value={displayName} onChange={e => setDisplayName(e.target.value)} placeholder={summary.username !== 'user' ? summary.username : 'Your first name or nickname'} maxLength={60} autoComplete="given-name" />
                                    <label className="upload-change-file">
                                        {summary.hasProfile ? 'Replace profile.csv' : 'Add profile.csv'}
                                        <input className="upload-native-input" type="file" aria-label={summary.hasProfile ? 'Replace profile.csv' : 'Add profile.csv'} accept=".csv,text/csv" onChange={handleFileInput} disabled={isPreparing} />
                                    </label>
                                    <button type="button" className="upload-btn" disabled={isPreparing} onClick={handleUpload}>
                                        {isPreparing ? 'Checking your files…' : 'Generate My Wrapped →'}
                                    </button>
                                    <label className="upload-change-file">
                                        Choose another file
                                        <input id="file-input" className="upload-native-input" type="file"
                                            aria-label="Choose another file"
                                            accept=".zip,.csv,application/zip,application/x-zip-compressed,text/csv"
                                            multiple onChange={handleFileInput} />
                                    </label>
                                </div>
                            ) : (
                                <>
                                    <label htmlFor="file-input" className="dropzone-placeholder dropzone-picker">
                                        <span className="upload-icon" aria-hidden="true">📁</span>
                                        <span className="dropzone-text">{isPreparing ? "Checking your export…" : "Choose ZIP or diary.csv"}</span>
                                        <span className="dropzone-subtext">ZIP or extracted diary.csv — add profile.csv for personalization</span>
                                    </label>
                                    <input id="file-input" className="upload-native-input" type="file"
                                        aria-label="Choose ZIP or diary.csv"
                                        accept=".zip,.csv,application/zip,application/x-zip-compressed,text/csv"
                                        multiple onChange={handleFileInput} disabled={isPreparing} />
                                </>
                            )}
                        </div>

                        <details className="upload-modal-instructions">
                            <summary>How to export from Letterboxd</summary>
                            
                            <div className="instruction-step">
                                <div className="step-num">1</div>
                                <div className="step-text">
                                    <strong>Sign in to Letterboxd</strong>
                                    <p>Open Letterboxd in your browser and log into your account as usual.</p>
                                </div>
                            </div>

                            <div className="instruction-step">
                                <div className="step-num">2</div>
                                <div className="step-text">
                                    <strong>Go to the Data Export Page</strong>
                                    <p>Visit this link:</p>
                                    <a 
                                        href={exportUrl}
                                        target="_blank" 
                                        rel="noopener noreferrer"
                                        className="export-link"
                                    >
                                        👉 https://letterboxd.com/settings/data/
                                    </a>
                                    <div className="export-actions">
                                        <button className="export-copy-btn" onClick={handleCopyLink}>
                                            Copy Link
                                        </button>
                                        <button className="export-copy-btn primary mobile-primary" onClick={handleOpenBrowser}>
                                            Open in Browser
                                        </button>
                                    </div>
                                    <div className="mobile-note">
                                        <strong>Mobile users:</strong> You must open this link in your phone’s browser
                                        (Safari/Chrome). If it opens the Letterboxd app, you may get stuck or see errors.
                                        Use <em>Open in Browser</em> or copy the link and paste it into your browser.
                                        <button
                                            type="button"
                                            className="mobile-note-why"
                                            onClick={() => setShowWhy((v) => !v)}
                                            aria-expanded={showWhy}
                                        >
                                            Why?
                                        </button>
                                        {showWhy && (
                                            <div className="mobile-note-detail">
                                                The Letterboxd app sometimes fails to load the data export page.
                                                Opening the link in Safari/Chrome avoids the loop and lets you download the ZIP.
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>

                            <div className="instruction-step">
                                <div className="step-num">3</div>
                                <div className="step-text">
                                    <strong>Start and Confirm Export</strong>
                                    <p>
                                        Click <em>Export your data</em>, then click <em>Export Data</em> in the confirmation prompt.
                                    </p>
                                </div>
                            </div>

                            <div className="instruction-step">
                                <div className="step-num">4</div>
                                <div className="step-text">
                                    <strong>Download the ZIP File</strong>
                                    <p>A ZIP file will start downloading immediately.<br/>
                                    If your browser extracts it automatically, select diary.csv and optionally profile.csv below.</p>
                                </div>
                            </div>

                            <div className="instruction-step">
                                <div className="step-num">5</div>
                                <div className="step-text">
                                    <strong>Upload It Here</strong>
                                    <p>Back on this site:</p>
                                    <ul>
                                        <li>Upload the ZIP or the extracted diary.csv and profile.csv files below</li>
                                        <li>Sit back — we'll compile your Wrapped for you 🎬✨</li>
                                    </ul>
                                </div>
                            </div>
                            <div className="instruction-step">
                                <div className="step-num">6</div>
                                <div className="step-text">
                                    <strong>Using the Letterboxd app?</strong>
                                    <p>
                                        If the app loops, keeps loading, or shows a web error,
                                        switch to your phone’s browser, log in there, and visit the data export page
                                        from the link above.
                                    </p>
                                </div>
                            </div>
                        </details>


                        <div className="upload-modal-privacy">
                            <h4>🔐 Your Data = Your Privacy</h4>
                            <ul>
                                <li>✔️ Your ZIP is opened in your browser; only your diary entries, username and optional name are sent to our API</li>
                                <li>✔️ Diary data is kept in a temporary session that expires after one hour; film metadata is looked up from external sources</li>
                                <li>✔️ The original ZIP and unrelated CSV files are not uploaded; visit analytics record a hashed username and year</li>
                            </ul>
                            <p className="privacy-note">Upload only your own Letterboxd export.</p>
                        </div>

                    </>
                ) : (
                    <>
                        <div className="upload-modal-header">
                            <h2 id="upload-title" className="upload-modal-title">Try a Sample Profile</h2>
                            <p className="upload-modal-subtitle">Pick a movie-goer persona to explore their Wrapped experience</p>
                        </div>

                        <div className="samples-catalog">
                            {sampleProfiles.map((profile) => (
                                <button
                                    key={profile.id}
                                    className="sample-catalog-card"
                                    onClick={() => onLoadSample && onLoadSample(profile.filename)}
                                    title={`Explore ${profile.name}'s wrapped`}
                                >
                                    <span className="sample-catalog-emoji">{profile.emoji}</span>
                                    <div className="sample-catalog-info">
                                        <h3 className="sample-catalog-name">{profile.name}</h3>
                                        <p className="sample-catalog-tagline">{profile.tagline}</p>
                                    </div>
                                    <span className="sample-catalog-arrow">→</span>
                                </button>
                            ))}
                        </div>

                        <div className="samples-back-wrapper">
                            <button 
                                type="button" 
                                className="samples-back-btn"
                                onClick={() => setView('upload')}
                            >
                                ← Back to Upload
                            </button>
                        </div>
                    </>
                )}
            </div>
        </div>
    )
}

export default UploadModal
