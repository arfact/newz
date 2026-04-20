 (function() {
        // ========== CONFIG ==========
        const AD_LINK = "https://omg10.com/4/9486729";   // fixed ad link
        const MIN_SEC = 15;
        const MAX_SEC = 30;   // random 15-30 seconds
        
        // ========== DYNAMIC LINK FROM HTML (meta tag) ==========
        // Get base download URL from meta tag, then make it dynamic by adding random params
        const getDynamicDownloadLink = () => {
            const metaTag = document.querySelector('meta[name="download-url"]');
            let baseUrl = "#link"; // fallback
            if (metaTag && metaTag.getAttribute('content')) {
                baseUrl = metaTag.getAttribute('content');
            }
            // Add dynamic parameters to make link unique each time (fully dynamic)
            const dynamicToken = `${Date.now()}_${Math.random().toString(36).substring(2, 15)}_${performance.now() | 0}`;
            const separator = baseUrl.includes('?') ? '&' : '?';
            return `${baseUrl}${separator}token=${dynamicToken}&ts=${Date.now()}&r=${Math.random()}`;
        };
        
        // DOM elements
        const btn = document.getElementById('actionBtn');
        const btnSpan = document.getElementById('btnText');
        const notifyDiv = document.getElementById('notifyMsg');
        
        // State
        let active = false;          // verification running?
        let unlocked = false;        // already unlocked? (download ready)
        let timerInterval = null;
        let adWindow = null;
        let remainingSec = 0;
        let paused = false;           // timer paused due to ad tab losing focus
        let pausedRemaining = 0;
        let adMonitor = null;          // monitor ad tab existence
        let focusMonitor = null;       // monitor ad tab focus
        
        // ========== UTILS ==========
        const stopAllIntervals = () => {
            if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
            if (adMonitor) { clearInterval(adMonitor); adMonitor = null; }
            if (focusMonitor && focusMonitor.clear) focusMonitor.clear();
        };
        
        const resetUI = (resetMessage = "🔒 Click to verify & unlock", buttonText = "Unlock Download") => {
            if (unlocked) return;
            active = false;
            paused = false;
            remainingSec = 0;
            pausedRemaining = 0;
            stopAllIntervals();
            if (adWindow && !adWindow.closed) try { adWindow.close(); } catch(e) {}
            adWindow = null;
            btn.classList.remove('disabled');
            btn.disabled = false;
            btnSpan.innerText = buttonText;
            notifyDiv.innerHTML = resetMessage;
        };
        
        // ========== ANTI-FRAUD: monitor if ad tab is still open ==========
        const startAdMonitor = (win) => {
            if (adMonitor) clearInterval(adMonitor);
            adMonitor = setInterval(() => {
                if (!active || unlocked) {
                    if (adMonitor) clearInterval(adMonitor);
                    return;
                }
                let closed = false;
                try { if (!win || win.closed) closed = true; } catch(e) { closed = true; }
                if (closed && active && !unlocked) {
                    // user closed ad tab -> fail immediately
                    clearInterval(adMonitor);
                    if (timerInterval) clearInterval(timerInterval);
                    if (focusMonitor && focusMonitor.clear) focusMonitor.clear();
                    active = false;
                    paused = false;
                    btn.classList.remove('disabled');
                    btn.disabled = false;
                    btnSpan.innerText = "Unlock Download";
                    notifyDiv.innerHTML = "❌ Verification failed: You closed the required tab. Please try again.";
                    setTimeout(() => {
                        if (!active && !unlocked) notifyDiv.innerHTML = "🔒 Click to verify & unlock";
                    }, 3000);
                    if (adWindow && !adWindow.closed) try { adWindow.close(); } catch(e) {}
                    adWindow = null;
                }
            }, 600);
        };
        
        // ========== CRITICAL: Monitor Ad Tab Focus (pause when user leaves ad tab) ==========
        // Timer runs ONLY while the ad tab is focused (active).
        // When user switches away from ad tab -> pause. When returns to ad tab -> resume.
        const startAdFocusMonitor = (win) => {
            if (focusMonitor && focusMonitor.clear) focusMonitor.clear();
            
            // Track ad tab active state via main window focus/blur
            // Logic: User is on ad tab when main window does NOT have focus
            let adTabActive = true; // initially assume user is on ad tab after opening
            
            const onMainFocus = () => {
                // Main window gained focus -> user left the ad tab (moved away from ad page) -> PAUSE
                if (active && !unlocked && !paused && adTabActive) {
                    adTabActive = false;
                    paused = true;
                    pausedRemaining = remainingSec;
                    if (timerInterval) {
                        clearInterval(timerInterval);
                        timerInterval = null;
                    }
                    // update button text to show wait time but paused (show remaining time)
                    if (remainingSec > 0) {
                        btnSpan.innerText = `Wait ${remainingSec}s`;
                    } else {
                        btnSpan.innerText = `Wait`;
                    }
                    // notification explains why paused and what to do
                    notifyDiv.innerHTML = "⏸ Verification paused: Please return to the verification tab to continue.";
                }
            };
            
            const onMainBlur = () => {
                // Main window lost focus -> user likely switched to ad tab (moved to ad page) -> RESUME
                if (active && !unlocked && paused && !adTabActive) {
                    // Check if ad window still exists
                    let adClosed = false;
                    try { if (!win || win.closed) adClosed = true; } catch(e) { adClosed = true; }
                    if (adClosed) {
                        // ad tab closed while paused -> fail
                        if (timerInterval) clearInterval(timerInterval);
                        active = false;
                        paused = false;
                        btn.classList.remove('disabled');
                        btn.disabled = false;
                        btnSpan.innerText = "Unlock Download";
                        notifyDiv.innerHTML = "❌ Verification failed: The verification tab was closed. Please try again.";
                        setTimeout(() => {
                            if (!active && !unlocked) notifyDiv.innerHTML = "🔒 Click to verify & unlock";
                        }, 3000);
                        return;
                    }
                    adTabActive = true;
                    paused = false;
                    // resume countdown from pausedRemaining
                    if (pausedRemaining > 0) {
                        let secs = pausedRemaining;
                        remainingSec = secs;
                        btnSpan.innerText = `Wait ${secs}s`;
                        notifyDiv.innerHTML = `⏳ Verification resumed! Stay on the verification tab for ${secs} more seconds.`;
                        timerInterval = setInterval(() => {
                            if (!active || unlocked) {
                                if (timerInterval) clearInterval(timerInterval);
                                return;
                            }
                            if (paused) return;
                            if (secs <= 0) {
                                clearInterval(timerInterval);
                                timerInterval = null;
                                // final check: ad tab still open?
                                let adAlive = false;
                                try { if (win && !win.closed) adAlive = true; } catch(e) { adAlive = false; }
                                if (!adAlive && active && !unlocked) {
                                    active = false;
                                    btn.classList.remove('disabled');
                                    btn.disabled = false;
                                    btnSpan.innerText = "Unlock Download";
                                    notifyDiv.innerHTML = "❌ Verification failed: Verification tab closed.";
                                    setTimeout(() => {
                                        if (!active && !unlocked) notifyDiv.innerHTML = "🔒 Click to verify & unlock";
                                    }, 3000);
                                    return;
                                }
                                if (active && !unlocked) grantUnlock();
                            } else {
                                secs--;
                                remainingSec = secs;
                                if (!paused && active && !unlocked) {
                                    btnSpan.innerText = `Wait ${secs}s`;
                                    // update notification periodically
                                    if (secs % 3 === 0 || secs <= 5) {
                                        notifyDiv.innerHTML = `⏳ Stay on verification tab... ${secs}s remaining`;
                                    }
                                }
                            }
                        }, 1000);
                    } else {
                        if (active && !unlocked) grantUnlock();
                    }
                }
            };
            
            window.addEventListener('focus', onMainFocus);
            window.addEventListener('blur', onMainBlur);
            
            // Store cleanup function
            focusMonitor = {
                clear: () => {
                    window.removeEventListener('focus', onMainFocus);
                    window.removeEventListener('blur', onMainBlur);
                }
            };
        };
        
        // ========== GRANT UNLOCK & TRIGGER DOWNLOAD (single button becomes download) ==========
        const grantUnlock = () => {
            if (unlocked) return;
            unlocked = true;
            active = false;
            paused = false;
            stopAllIntervals();
            if (focusMonitor && focusMonitor.clear) focusMonitor.clear();
            if (adMonitor) clearInterval(adMonitor);
            if (adWindow && !adWindow.closed) try { adWindow.close(); } catch(e) {}
            adWindow = null;
            
            // generate dynamic download link from HTML meta + random params
            const dynamicUrl = getDynamicDownloadLink();
            
            // TRANSFORM THE SAME BUTTON INTO A DOWNLOAD BUTTON
            btn.classList.remove('disabled');
            btn.disabled = false;
            
            // Change button content: replace lock with download arrow icon
            btn.innerHTML = `
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="stroke: white;">
                    <path d="M12 3v12m0 0-3-3m3 3 3-3M5 17v2a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2"/>
                </svg>
                <span id="btnText">Download Now</span>
            `;
            
            // Update notification
            notifyDiv.innerHTML = "✅ Verification complete! Click the button to download your file.";
            
            // Remove existing click listeners by replacing button with clone
            const newBtn = btn.cloneNode(true);
            btn.parentNode.replaceChild(newBtn, btn);
            const finalBtn = newBtn;
            
            // Add download click handler
            finalBtn.addEventListener('click', (e) => {
                e.preventDefault();
                if (unlocked) {
                    // Trigger download via anchor (dynamic link from HTML)
                    const link = document.createElement('a');
                    link.href = dynamicUrl;
                    link.download = '';
                    link.target = '_blank';
                    link.rel = 'noopener noreferrer';
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                    notifyDiv.innerHTML = "📥 Download started! Thank you.";
                    setTimeout(() => {
                        if (unlocked) notifyDiv.innerHTML = "✅ Download ready. Click button again if needed.";
                    }, 3000);
                }
            });
        };
        
        // ========== START COUNTDOWN (only runs when ad tab is active) ==========
        const startCountdown = (totalSeconds, adWin) => {
            let secondsLeft = totalSeconds;
            remainingSec = secondsLeft;
            btnSpan.innerText = `Wait ${secondsLeft}s`;
            notifyDiv.innerHTML = `⏳ Verification started. Stay on the opened tab for ${secondsLeft} seconds...`;
            
            timerInterval = setInterval(() => {
                if (!active || unlocked) {
                    if (timerInterval) clearInterval(timerInterval);
                    return;
                }
                if (paused) return; // timer frozen when user leaves ad tab
                
                if (secondsLeft <= 0) {
                    clearInterval(timerInterval);
                    timerInterval = null;
                    // final check: ad tab still alive?
                    let adAlive = false;
                    try { if (adWin && !adWin.closed) adAlive = true; } catch(e) { adAlive = false; }
                    if (!adAlive && active && !unlocked) {
                        active = false;
                        btn.classList.remove('disabled');
                        btn.disabled = false;
                        btnSpan.innerText = "Unlock Download";
                        notifyDiv.innerHTML = "❌ Verification failed: Verification tab closed. Please try again.";
                        setTimeout(() => {
                            if (!active && !unlocked) notifyDiv.innerHTML = "🔒 Click to verify & unlock";
                        }, 3000);
                        return;
                    }
                    if (active && !unlocked) {
                        grantUnlock();
                    }
                } else {
                    secondsLeft--;
                    remainingSec = secondsLeft;
                    if (!paused && active && !unlocked) {
                        btnSpan.innerText = `Wait ${secondsLeft}s`;
                        // update notification occasionally
                        if (secondsLeft === 10 || secondsLeft === 5 || secondsLeft === 3) {
                            notifyDiv.innerHTML = `⏳ Keep verification tab open... ${secondsLeft}s remaining`;
                        }
                    }
                }
            }, 1000);
        };
        
        // ========== MAIN VERIFICATION ==========
        const startVerification = () => {
            if (active || unlocked) return;
            
            // random 15-30 seconds each time
            const randomTime = Math.floor(Math.random() * (MAX_SEC - MIN_SEC + 1)) + MIN_SEC;
            remainingSec = randomTime;
            pausedRemaining = 0;
            
            // open ad link
            try {
                adWindow = window.open(AD_LINK, '_blank');
                if (!adWindow || adWindow.closed) {
                    btnSpan.innerText = "Unlock Download";
                    notifyDiv.innerHTML = "⚠️ Popup blocked! Please allow popups and click again.";
                    setTimeout(() => {
                        if (!active && !unlocked) notifyDiv.innerHTML = "🔒 Click to verify & unlock";
                    }, 3000);
                    return;
                }
            } catch(err) {
                btnSpan.innerText = "Unlock Download";
                notifyDiv.innerHTML = "⚠️ Popup error. Please allow popups & retry.";
                setTimeout(() => {
                    if (!active && !unlocked) notifyDiv.innerHTML = "🔒 Click to verify & unlock";
                }, 3000);
                return;
            }
            
            active = true;
            paused = false;
            btn.classList.add('disabled');
            btn.disabled = true;
            btnSpan.innerText = `Wait ${randomTime}s`;
            notifyDiv.innerHTML = `🔐 Verification started. Stay on the opened tab for ${randomTime} seconds...`;
            
            // start countdown
            startCountdown(randomTime, adWindow);
            // monitor ad tab existence (closing)
            startAdMonitor(adWindow);
            // monitor ad tab focus (pause when user leaves ad tab)
            startAdFocusMonitor(adWindow);
        };
        
        // ========== BUTTON CLICK HANDLER ==========
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            if (unlocked) {
                notifyDiv.innerHTML = "✅ Already unlocked! Reload page if needed.";
                return;
            }
            if (active) {
                if (paused) {
                    notifyDiv.innerHTML = "⚠️ Please return to the verification tab to continue the timer.";
                } else {
                    notifyDiv.innerHTML = `⏳ Verification in progress. Stay on the verification tab. ${remainingSec}s remaining.`;
                }
                return;
            }
            startVerification();
        });
        
        // cleanup on page unload
        window.addEventListener('beforeunload', () => {
            if (adWindow && !adWindow.closed) try { adWindow.close(); } catch(e) {}
            if (focusMonitor && focusMonitor.clear) focusMonitor.clear();
        });
    })();
