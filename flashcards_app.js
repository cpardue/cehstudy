// CEHStudy Flashcard App - Core Application
// Simplified: All 20 modules always active, no module selection UI

(function() {
    'use strict';

    // === State ===
    let allCards = [];
    let currentIndex = 0;
    let reviewedSet = new Set();
    let shuffleDeck = true;
    let sessionReviewedCount = 0; // resets on page load

    // Spaced repetition state: { "moduleId-qHash": { lastReview: timestamp, ease: number, interval: number, repetitions: number } }
    let srData = {};

    // === DOM Elements ===
    const progressBar = document.getElementById('progressBar');
    const fcCard = document.getElementById('fcCard');
    const placeholderCard = document.getElementById('placeholderCard');
    const fcModuleLabel = document.getElementById('fcModuleLabel');
    const fcTitle = document.getElementById('fcTitle');
    const fcInfo = document.getElementById('fcInfo');
    const fcHint = document.getElementById('fcHint');
    const fcCounter = document.getElementById('fcCounter');
    const prevBtn = document.getElementById('prevBtn');
    const nextBtn = document.getElementById('nextBtn');
    const reviewedLabel = document.getElementById('reviewedLabel');
    const globalReviewed = document.getElementById('globalReviewed');

    // === localStorage Keys ===
    const STORAGE_KEY_REVIEWED = 'cehstudy_reviewed_v2';
    const STORAGE_KEY_INDEX = 'cehstudy_index';
    const STORAGE_KEY_SR = 'cehstudy_sr_v2';
    const STORAGE_KEY_STATS = 'cehstudy_stats';

    // === Initialize ===
    function init() {
        try {
            loadFromStorage();
            sessionReviewedCount = 0; // reset session counter on page load
            buildDeck();
            setupEventListeners();
            renderCard();
            updateReviewCount();
        } catch(e) {
            console.error('Init error:', e);
        }
    }

    // === Storage ===
    function loadFromStorage() {
        try {
            const rev = localStorage.getItem(STORAGE_KEY_REVIEWED);
            if (rev) reviewedSet = new Set(JSON.parse(rev));
            const idx = localStorage.getItem(STORAGE_KEY_INDEX);
            if (idx !== null) currentIndex = parseInt(idx, 10);

            // Load spaced repetition data
            const sr = localStorage.getItem(STORAGE_KEY_SR);
            if (sr) {
                try {
                    srData = JSON.parse(sr);
                } catch(e) { srData = {}; }
            }

            // Initialize stats if missing
            const stats = getStats();
            if (!stats.firstVisit) {
                stats.firstVisit = Date.now();
                saveStats();
            }
        } catch(e) {
            console.warn('Failed to load from localStorage:', e);
        }
    }

    function saveReviewed() {
        try {
            localStorage.setItem(STORAGE_KEY_REVIEWED, JSON.stringify([...reviewedSet]));
        } catch(e) { /* ignore */ }
    }

    function saveIndex() {
        try {
            localStorage.setItem(STORAGE_KEY_INDEX, currentIndex.toString());
        } catch(e) { /* ignore */ }
    }

    function saveSRData() {
        try {
            localStorage.setItem(STORAGE_KEY_SR, JSON.stringify(srData));
        } catch(e) { /* ignore */ }
    }

    // === Stats ===
    function getStats() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY_STATS);
            if (raw) return JSON.parse(raw);
        } catch(e) {}
        return { firstVisit: null, totalReviews: 0, sessions: [], lastSession: null };
    }

    function saveStats() {
        try {
            localStorage.setItem(STORAGE_KEY_STATS, JSON.stringify(getStats()));
        } catch(e) { /* ignore */ }
    }

    function recordReview(moduleId) {
        const stats = getStats();
        stats.totalReviews = (stats.totalReviews || 0) + 1;
        const today = new Date().toISOString().split('T')[0];
        if (!stats.sessions) stats.sessions = [];
        const existing = stats.sessions.find(s => s.date === today);
        if (existing) {
            existing.count = (existing.count || 0) + 1;
        } else {
            stats.sessions.push({ date: today, count: 1 });
        }
        stats.lastSession = { date: today, count: 1 };
        saveStats();

        // Track per-module review counts
        if (!stats.moduleReviews) stats.moduleReviews = {};
        stats.moduleReviews[moduleId] = (stats.moduleReviews[moduleId] || 0) + 1;
        saveStats();
    }

    // === Spaced Repetition ===
    function getCardSRKey(card) {
        return `${card.moduleId}-${card.q}`;
    }

    function updateSRForCard(card) {
        const key = getCardSRKey(card);
        if (!srData[key]) {
            srData[key] = { lastReview: 0, ease: 2.5, interval: 0, repetitions: 0 };
        }
        const entry = srData[key];
        entry.lastReview = Date.now();

        // SM-2 algorithm simplified
        if (entry.repetitions === 0) {
            entry.interval = 1;
        } else if (entry.repetitions === 1) {
            entry.interval = 6;
        } else {
            entry.interval = Math.round(entry.interval * entry.ease);
        }
        entry.repetitions++;
        saveSRData();
    }

    // === Reset Functions ===
    function resetProgress() {
        if (confirm('Reset all study progress? This cannot be undone.')) {
            reviewedSet.clear();
            srData = {};
            const stats = getStats();
            stats.totalReviews = 0;
            stats.sessions = [];
            stats.lastSession = null;
            saveStats();
            saveReviewed();
            saveSRData();
            updateReviewCount();
            renderStatsDashboard();
        }
    }

    // === Card Deck (all modules always active) ===
    function buildDeck() {
        allCards = [];
        CEH_DATA.modules.forEach(mod => {
            mod.sections.forEach(section => {
                section.cards.forEach(card => {
                    allCards.push({
                        moduleId: mod.id,
                        moduleTitle: mod.title,
                        sectionTitle: section.title,
                        q: card.q,
                        a: card.a
                    });
                });
            });
        });

        if (shuffleDeck) {
            shuffleArray(allCards);
        }

        currentIndex = 0;
    }

    function resetCardDeck() {
        buildDeck();
        renderCard();
        updateReviewCount();
        updateProgress();
        saveIndex();
    }

    function shuffleArray(arr) {
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
    }

    // === Render ===
    function htmlEscape(s) {
        return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }


    // === Card Transition Helper (Task 1.2) ===
    let isTransitioning = false;
    
    function animateCardTransition(direction, callback) {
        if (isTransitioning) return;
        isTransitioning = true;
        
        const exitClass = direction === 'next' ? 'slide-out-left' : 'slide-out-right';
        const enterClass = direction === 'next' ? 'slide-in-right' : 'slide-in-left';
        
        // Exit animation
        fcCard.classList.add(exitClass);
        
        setTimeout(() => {
            fcCard.classList.remove(exitClass);
            callback();
            
            // Enter animation
            fcCard.classList.add(enterClass);
            
            setTimeout(() => {
                fcCard.classList.remove(enterClass);
                isTransitioning = false;
            }, 200);
        }, 200);
    }

    function renderCard() {
        // Reset flip state when rendering new card
        resetCardFlip();
        
        if (allCards.length === 0) {
            fcCard.innerHTML = '';
            fcCard.appendChild(placeholderCard);
            placeholderCard.classList.remove('hidden');
            fcModuleLabel.classList.add('hidden');
            fcTitle.classList.add('hidden');
            fcInfo.classList.add('hidden');
            fcHint.textContent = 'No flashcards available';
            fcCounter.classList.add('hidden');
            prevBtn.disabled = true;
            nextBtn.disabled = true;
            return;
        }

        if (currentIndex < 0) currentIndex = 0;
        if (currentIndex >= allCards.length) currentIndex = allCards.length - 1;

        const card = allCards[currentIndex];

        placeholderCard.classList.add('hidden');
        fcModuleLabel.classList.remove('hidden');
        fcTitle.classList.remove('hidden');
        fcInfo.classList.remove('hidden');
        fcCounter.classList.remove('hidden');

        fcModuleLabel.textContent = `Module ${card.moduleId}: ${card.moduleTitle}`;
        fcTitle.innerHTML = htmlEscape(card.q).replace(/\n/g, '<br>');
        fcInfo.innerHTML = htmlEscape(card.a).replace(/\n/g, '<br>');
        fcCounter.textContent = `${currentIndex + 1} / ${allCards.length}`;
        // Add flip hint if not already present
        let flipHint = fcCard.querySelector('.flip-hint');
        if (!flipHint) {
            flipHint = document.createElement('div');
            flipHint.className = 'flip-hint';
            fcCard.appendChild(flipHint);
        }
        flipHint.textContent = 'Click to reveal answer';
        
        fcHint.textContent = 'Arrow keys or swipe to navigate';

        prevBtn.disabled = currentIndex === 0;
        nextBtn.disabled = currentIndex === allCards.length - 1;

        updateProgress();
    }

    function updateProgress() {
        if (allCards.length === 0) {
            progressBar.style.width = '0%';
            return;
        }
        const pct = ((currentIndex + 1) / allCards.length) * 100;
        if (progressBar) progressBar.style.width = pct + '%';
    }

    function updateReviewCount() {
        if (!globalReviewed) return; // Guard: element may not exist in HTML
        globalReviewed.textContent = sessionReviewedCount;

        const reviewedLabelEl = document.getElementById('reviewedLabel');
        const flameContainer = document.getElementById('flameContainer');
        const isFlameMilestone = sessionReviewedCount > 0 && sessionReviewedCount % 5 === 0;

        if (isFlameMilestone) {
            const flameCount = ((sessionReviewedCount / 5) % 3) + 1;
            if (flameContainer) flameContainer.textContent = '\u{1F525}'.repeat(flameCount);

            // Trigger green flash animation on "Reviewed" label and count
            if (reviewedLabelEl) {
                reviewedLabelEl.classList.remove('fire-active');
                void reviewedLabelEl.offsetWidth; // force reflow
                reviewedLabelEl.classList.add('fire-active');
            }
            globalReviewed.classList.remove('fire-active');
            void globalReviewed.offsetWidth; // force reflow
            globalReviewed.classList.add('fire-active');

            // Trigger flame appearance animation
            flameContainer.classList.remove('fire-active');
            void flameContainer.offsetWidth; // force reflow
            flameContainer.classList.add('fire-active');

            // Auto-remove fire-active after 1s to fade out flames + flash
            setTimeout(() => {
                if (reviewedLabelEl) reviewedLabelEl.classList.remove('fire-active');
                globalReviewed.classList.remove('fire-active');
                flameContainer.classList.remove('fire-active');
            }, 1000);
        } else if (flameContainer) {
            flameContainer.textContent = '';
            flameContainer.classList.remove('fire-active');
            if (reviewedLabelEl) reviewedLabelEl.classList.remove('fire-active');
            globalReviewed.classList.remove('fire-active');
        }
    }

    
    // === Card Flip Logic (Task 2.2) ===
    let isCardFlipped = false;
    
    function toggleCardFlip() {
        if (isTransitioning) return; // Don't allow flip during slide transition
        
        isCardFlipped = !isCardFlipped;
        fcCard.classList.toggle('flipped', isCardFlipped);
        
        // Update hint text based on flip state
        const hint = fcCard.querySelector('.flip-hint');
        if (hint) {
            hint.textContent = isCardFlipped ? 'Click to see question' : 'Click to reveal answer';
        }
    }
    
    function resetCardFlip() {
        isCardFlipped = false;
        fcCard.classList.remove('flipped');
    }

    // === Navigation ===
    function showNextCard() {
        if (allCards.length === 0 || isTransitioning) return;
        
        if (currentIndex < allCards.length - 1) {
            animateCardTransition('next', () => {
                currentIndex++;
                saveIndex();
                renderCard();
            });
        } else {
            shuffleDeck = true;
            buildDeck();
            animateCardTransition('next', () => {
                renderCard();
                updateReviewCount();
            });
        }
    }

    function showPrevCard() {
        if (allCards.length === 0 || isTransitioning) return;
        
        if (currentIndex > 0) {
            animateCardTransition('prev', () => {
                currentIndex--;
                saveIndex();
                renderCard();
            });
        }
    }

    function markReviewed() {
        if (allCards.length === 0) return;
        const card = allCards[currentIndex];
        const key = `${card.moduleId}-${card.q}`;
        if (!reviewedSet.has(key)) {
            reviewedSet.add(key);
            saveReviewed();
        }
        sessionReviewedCount++;
        updateReviewCount();
        recordReview(card.moduleId);
        updateSRForCard(card);
    }

    // === Event Listeners ===
    function setupEventListeners() {
        prevBtn.addEventListener('click', () => { showPrevCard(); markReviewed(); });
        nextBtn.addEventListener('click', () => { showNextCard(); markReviewed(); });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowRight') {
                e.preventDefault();
                showNextCard();
                markReviewed();
            } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                showPrevCard();
                markReviewed();
            }
        });

        let touchStartX = 0;
        let touchEndX = 0;

        if (fcCard) {
            fcCard.addEventListener('touchstart', (e) => {
                touchStartX = e.changedTouches[0].screenX;
            }, { passive: true });

            fcCard.addEventListener('touchend', (e) => {
                touchEndX = e.changedTouches[0].screenX;
                const diff = touchStartX - touchEndX;
                if (Math.abs(diff) > 50) {
                    if (diff > 0) {
                        showNextCard();
                        markReviewed();
                    } else {
                        showPrevCard();
                        markReviewed();
                    }
                }
            }, { passive: true });

            // Removed: Old click-to-navigate listener (now using flip animation instead)
        // Card clicks now trigger flip via the listener added at bottom of file
        }

        // Stats dashboard toggle
        const statsToggle = document.getElementById('statsToggle');
        if (statsToggle) {
            statsToggle.addEventListener('click', () => {
                renderStatsDashboard();
                const panel = document.getElementById('statsPanel');
                if (panel) panel.classList.toggle('open');
            });
        }

        // Reset buttons in stats panel
        document.addEventListener('click', (e) => {
            if (e.target.classList.contains('stats-reset-all')) resetProgress();
        });

        // Card flip on click (Task 2.2)
        fcCard.addEventListener('click', (e) => {
            // Don't flip if clicking navigation buttons or other interactive elements
            if (e.target.closest('button') || e.target.closest('a')) return;
            toggleCardFlip();
        });
        
        // Keyboard shortcut: Space to flip
        document.addEventListener('keydown', (e) => {
            if (e.key === ' ' && !e.target.matches('input, textarea, button')) {
                e.preventDefault();
                toggleCardFlip();
            }
        });
    }

    // === Stats Dashboard ===
    function renderStatsDashboard() {
        const panel = document.getElementById('statsPanel');
        if (!panel) return;

        const stats = getStats();
        const totalCards = CEH_DATA.modules.reduce((sum, m) => sum + m.sections.reduce((s, sec) => s + sec.cards.length, 0), 0);
        const reviewedCount = reviewedSet.size;
        const pct = totalCards > 0 ? Math.round((reviewedCount / totalCards) * 100) : 0;

        // Per-module progress
        let moduleRows = '';
        CEH_DATA.modules.forEach(mod => {
            const modCards = mod.sections.reduce((s, sec) => s + sec.cards.length, 0);
            const modReviewed = mod.sections.reduce((s, sec) => s + sec.cards.filter(c => reviewedSet.has(`${mod.id}-${c.q}`)).length, 0);
            const modPct = modCards > 0 ? Math.round((modReviewed / modCards) * 100) : 0;

            moduleRows += `
                <tr class="stats-module-row">
                    <td>${mod.id}</td>
                    <td>${mod.title}</td>
                    <td>${modReviewed}/${modCards}</td>
                    <td>
                        <div class="stats-bar"><div class="stats-bar-fill" style="width:${modPct}%"></div></div>
                    </td>
                    <td>${modPct}%</td>
                    <td><button class="stats-reset-module" data-module-id="${mod.id}" title="Reset module progress">&times;</button></td>
                </tr>`;
        });

        // Streak calculation
        let streak = 0;
        const today = new Date();
        if (stats.sessions && stats.sessions.length > 0) {
            for (let i = 0; i < 365; i++) {
                const d = new Date(today);
                d.setDate(d.getDate() - i);
                const dateStr = d.toISOString().split('T')[0];
                const session = stats.sessions.find(s => s.date === dateStr);
                if (session) {
                    streak++;
                } else {
                    break;
                }
            }
        }

        panel.innerHTML = `
            <div class="stats-header">
                <h3>Study Dashboard</h3>
                <button class="stats-close" id="statsClose">&times;</button>
            </div>
            <div class="stats-overview">
                <div class="stat-card">
                    <div class="stat-value">${pct}%</div>
                    <div class="stat-label">Overall Progress</div>
                </div>
                <div class="stat-card">
                    <div class="stat-value">${reviewedCount}</div>
                    <div class="stat-label">Cards Reviewed</div>
                </div>
                <div class="stat-card">
                    <div class="stat-value">${stats.totalReviews || 0}</div>
                    <div class="stat-label">Total Reviews</div>
                </div>
                <div class="stat-card">
                    <div class="stat-value">${streak}</div>
                    <div class="stat-label">Day Streak</div>
                </div>
            </div>
            <table class="stats-table">
                <thead>
                    <tr><th>#</th><th>Module</th><th>Reviewed</th><th>Progress</th><th>%</th><th></th></tr>
                </thead>
                <tbody>${moduleRows}</tbody>
            </table>
            <div class="stats-footer">
                <button class="stats-reset-all" id="statsResetAll">Reset All Progress</button>
            </div>
        `;

        const statsClose = document.getElementById('statsClose');
        if (statsClose) {
            statsClose.addEventListener('click', () => {
                panel.classList.remove('open');
            });
        }
    }

    
    // === Start ===
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    // Reset sessionReviewedCount when user navigates back to this page (bfcache)
    window.addEventListener('pageshow', (event) => {
        if (event.persisted) {
            // Page was loaded from bfcache — reset session counter
            sessionReviewedCount = 0;
            updateReviewCount();
        }
    });

})();