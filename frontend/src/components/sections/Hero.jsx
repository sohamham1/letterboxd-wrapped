import { WRAPPED_YEAR } from '../../utils/wrappedYear'
import React from 'react'
import { greetingName } from '../../utils/exportData'

function Hero({ userData, year = WRAPPED_YEAR }) {
    const name = greetingName(userData)
    return (
        <div className="wrapped__hero-content">
            <span className="wrapped__label animate-fade-up">Your {year} in Film</span>
            <h1 className="wrapped__hero-title text-display animate-fade-up delay-1">
                {name ? <>Hey, <span className="text-gradient-blue">{name}</span></> : <>Your year, <span className="text-gradient-blue">unwrapped.</span></>}
            </h1>
            <p className="wrapped__hero-subtitle animate-fade-up delay-2">
                You had quite the cinematic year! Let's dive in
            </p>
            <div className="wrapped__scroll-hint animate-fade-in delay-5">
                <span>Scroll to explore</span>
                <div className="wrapped__scroll-arrow">↓</div>
            </div>
        </div>
    )
}

export default Hero
