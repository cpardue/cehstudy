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
    
    // Gamification state
    let comboCount = 0;           // consecutive quick reviews
    let lastReviewTime = 0;       // timestamp of last card review
    let comboTimer = null;        // timeout to reset combo
    const COMBO_WINDOW_MS = 5000; // combo resets after 5s idle
    let deckPassCount = 0;        // how many times user has completed the full deck
    let sessionStartTime = 0;     // when current session started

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
            sessionStartTime = Date.now();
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

    function updateBackgroundMilestone() {
        const body = document.body;
        // Remove all milestone classes first
        body.classList.remove('bg-milestone-100', 'bg-milestone-200', 'bg-milestone-300');
        
        if (sessionReviewedCount >= 300) {
            body.classList.add('bg-milestone-300');
        } else if (sessionReviewedCount >= 200) {
            body.classList.add('bg-milestone-200');
        } else if (sessionReviewedCount >= 100) {
            body.classList.add('bg-milestone-100');
        }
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
            if (progressBar) progressBar.style.width = '0%';
            return;
        }
        const pct = ((currentIndex + 1) / allCards.length) * 100;
        if (progressBar) progressBar.style.width = pct + '%';
        
        // Feature 2: Update milestone stars on progress bar
        updateMilestoneStars();
    }
    
    function updateMilestoneStars() {
        const container = document.getElementById('progressContainer');
        if (!container) return;
        
        // Remove existing stars
        container.querySelectorAll('.milestone-star').forEach(s => s.remove());
        
        if (allCards.length === 0) return;
        
        // Add star markers every 5 cards
        for (let i = 5; i < allCards.length; i += 5) {
            const starPct = ((i + 1) / allCards.length) * 100;
            const star = document.createElement('div');
            star.className = 'milestone-star';
            star.style.left = starPct + '%';
            
            // Light up if user has passed this milestone in current session
            const cardsReviewedInSession = Math.min(sessionReviewedCount, allCards.length);
            if (cardsReviewedInSession >= i) {
                star.classList.add('star-lit');
            }
            
            star.textContent = '\u2B50';
            container.appendChild(star);
        }
        
        // Show "X more to next star" hint
        const nextMilestone = Math.ceil((currentIndex + 1) / 5) * 5;
        const cardsToNext = nextMilestone - (currentIndex + 1);
        if (cardsToNext > 0 && cardsToNext <= 10 && allCards.length > 0) {
            fcHint.textContent = cardsToNext + ' more card' + (cardsToNext === 1 ? '' : 's') + ' to next \u2B50';
        } else {
            fcHint.textContent = 'Arrow keys or swipe to navigate';
        }
    }

    function updateReviewCount() {
        if (!globalReviewed) return; // Guard: element may not exist in HTML
        globalReviewed.textContent = sessionReviewedCount;

        const reviewedLabelEl = document.getElementById('reviewedLabel');
        const flameContainer = document.getElementById('flameContainer');
        
        // Feature 1: Cycling flame intensity based on session count
        let flameEmoji = '';
        let flameClass = '';
        
        if (sessionReviewedCount >= 5) {
            const FLAME = '\u{1F525}';
            
            // Determine emoji count based on exact spec thresholds (capped at 5)
            let flameCount;
            if (sessionReviewedCount < 10) {
                flameCount = 1;       // 5-9: single flame
            } else if (sessionReviewedCount < 20) {
                flameCount = 2;       // 10-19: two flames
            } else if (sessionReviewedCount < 40) {
                flameCount = 3;       // 20-39: three flames
            } else if (sessionReviewedCount < 50) {
                flameCount = 4;       // 40-49: four flames
            } else {
                flameCount = 5;       // 50+: always five flames, no further growth
            }
            
            flameEmoji = FLAME.repeat(flameCount);
            
            // Visual tier: cycles small→medium→blazing every 5 cards starting at 20
            if (sessionReviewedCount < 20) {
                // Pre-cycle phase: fixed tiers matching emoji count
                if (sessionReviewedCount >= 10) {
                    flameClass = 'fire-medium';
                } else {
                    flameClass = 'fire-small';
                }
            } else {
                // Cycling phase (20+): loop through three visual tiers
                const cyclePos = Math.floor((sessionReviewedCount - 20) / 5) % 3;
                if (cyclePos === 0) {
                    flameClass = 'fire-small';   // 0.9rem, opaque
                } else if (cyclePos === 1) {
                    flameClass = 'fire-medium';  // 1.2rem, glow
                } else {
                    flameClass = 'fire-blazing'; // 1.5rem, flicker
                }
            }
        }

        if (flameContainer) {
            flameContainer.textContent = flameEmoji;
            flameContainer.className = ''; // reset classes
            if (flameClass) {
                void flameContainer.offsetWidth; // force reflow
                flameContainer.classList.add('fire-active', flameClass);
            }
        }

        // Background color milestones at 100, 200, 300 cards
        updateBackgroundMilestone();

        // Pulse animation on counter when active
        if (sessionReviewedCount > 0 && reviewedLabelEl) {
            reviewedLabelEl.classList.add('counter-pulse');
            setTimeout(() => reviewedLabelEl.classList.remove('counter-pulse'), 600);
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
            deckPassCount = 0; // Reset for new pass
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
        
        // Feature 3: Combo multiplier logic
        const now = Date.now();
        const timeSinceLast = now - lastReviewTime;
        
        if (lastReviewTime > 0 && timeSinceLast < COMBO_WINDOW_MS) {
            comboCount++;
        } else {
            comboCount = 1; // Start new combo (first card or after idle reset)
        }
        lastReviewTime = now;
        
        // Reset combo timer - if no review within window, reset combo
        if (comboTimer) clearTimeout(comboTimer);
        comboTimer = setTimeout(() => {
            comboCount = 0;
            hideComboDisplay();
        }, COMBO_WINDOW_MS);
        
        // Show combo display if active
        if (comboCount >= 2) {
            console.log('[COMBO] Showing x' + comboCount + ' (time since last: ' + timeSinceLast + 'ms)');
            showComboDisplay(comboCount);
        } else {
            console.log('[COMBO] Not showing - count=' + comboCount + ', lastReviewTime=' + lastReviewTime);
        }
        
        updateReviewCount();
        recordReview(card.moduleId);
        updateSRForCard(card);
        
        // Feature 4: Check if user completed the full deck
        checkDeckCompletion();
    }
    
    function checkDeckCompletion() {
        // User completes a "pass" when they've navigated through all cards
        // We track this by seeing if currentIndex wrapped around (went past last card)
        if (allCards.length === 0) return;
        
        const totalReviewed = reviewedSet.size;
        const totalCards = allCards.length;
        
        // Only trigger once per full deck completion
        if (totalReviewed >= totalCards && deckPassCount === 0) {
            deckPassCount++;
            triggerDeckCompleteCelebration();
        }
    }
    
    function triggerDeckCompleteCelebration() {
        const elapsed = Math.round((Date.now() - sessionStartTime) / 1000);
        const minutes = Math.floor(elapsed / 60);
        const seconds = elapsed % 60;
        const timeStr = minutes > 0 ? minutes + 'm ' + seconds + 's' : seconds + 's';
        
        // Create confetti container
        const confettiContainer = document.createElement('div');
        confettiContainer.id = 'confettiContainer';
        confettiContainer.className = 'confetti-container';
        document.body.appendChild(confettiContainer);
        
        // Generate 50 confetti pieces with random properties
        for (let i = 0; i < 50; i++) {
            const piece = document.createElement('div');
            piece.className = 'confetti-piece';
            piece.style.left = Math.random() * 100 + '%';
            piece.style.animationDelay = Math.random() * 2 + 's';
            piece.style.animationDuration = (2 + Math.random() * 3) + 's';
            
            // Random colors from site palette
            const colors = ['var(--accent)', '#ffd700', '#ff6b6b', '#4ecdc4', '#45b7d1', '#96ceb4'];
            piece.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
            
            // Random shapes (circles and squares)
            if (Math.random() > 0.5) {
                piece.style.borderRadius = '50%';
            }
            
            confettiContainer.appendChild(piece);
        }
        
        // Show completion modal
        const modal = document.createElement('div');
        modal.id = 'deckCompleteModal';
        modal.className = 'deck-complete-modal';
        modal.innerHTML = `
            <div class="deck-complete-content">
                <div class="deck-complete-icon">\u{1F389}</div>
                <h2>DECK COMPLETE!</h2>
                <p class="deck-complete-stats">You reviewed all ${allCards.length} cards in ${timeStr}!</p>
                <p class="deck-complete-session">Session: ${sessionReviewedCount} reviews \u00B7 Combo peak: x${comboCount || 1}</p>
                <button class="deck-complete-dismiss" onclick="this.parentElement.parentElement.remove()">Keep Studying! \u{1F4AA}</button>
            </div>
        `;
        document.body.appendChild(modal);
        
        // Trigger modal entrance animation
        requestAnimationFrame(() => {
            modal.classList.add('modal-visible');
        });
        
        // Auto-remove confetti after 5s
        setTimeout(() => {
            if (confettiContainer.parentNode) confettiContainer.remove();
        }, 5000);
    }
    
    function showComboDisplay(count) {
        let comboEl = document.getElementById('comboDisplay');
        if (!comboEl) {
            comboEl = document.createElement('div');
            comboEl.id = 'comboDisplay';
            // Append directly to body with fixed positioning for reliability
            document.body.appendChild(comboEl);
        }
        
        // Scale intensity with combo level
        let label = 'x' + count + ' COMBO!';
        let cssClass = 'combo-active';
        if (count >= 10) { cssClass += ' combo-blazing'; label = '\u26A1 x' + count + ' COMBO!'; }
        else if (count >= 5) { cssClass += ' combo-hot'; label = '\u{1F525} x' + count + ' COMBO!'; }
        
        comboEl.textContent = label;
        comboEl.className = 'combo-display ' + cssClass;
        
        // Trigger pop animation
        void comboEl.offsetWidth;
        comboEl.classList.add('combo-pop');
        
        // Fade out after 1 second
        if (window._comboFadeTimer) clearTimeout(window._comboFadeTimer);
        window._comboFadeTimer = setTimeout(() => {
            comboEl.style.opacity = '0';
            setTimeout(() => {
                comboEl.classList.remove('combo-pop', 'combo-active', 'combo-hot', 'combo-blazing');
                comboEl.textContent = '';
                comboEl.style.opacity = '';
            }, 300); // wait for CSS transition to finish
        }, 1000);
    }
    
    function hideComboDisplay() {
        const comboEl = document.getElementById('comboDisplay');
        if (comboEl) {
            comboEl.classList.remove('combo-pop', 'combo-active', 'combo-hot', 'combo-blazing');
            comboEl.textContent = '';
        }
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