// App State
const state = {
    location: { lat: 21.4225, lng: 39.8262, status: 'Default (Mecca)' }, // Default to Mecca
    prayerTimes: null,
    currentDateStr: '',
    notificationsEnabled: false
};

const prayersList = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

// DOM Elements
const els = {
    dateDisplay: document.getElementById('current-date'),
    locationText: document.getElementById('location-text'),
    locationStatus: document.getElementById('location-status'),
    notifyBtn: document.getElementById('notify-btn'),
    nextPrayerName: document.getElementById('next-prayer-name'),
    timeRemaining: document.getElementById('time-remaining'),
    prayersGrid: document.getElementById('prayers-grid'),
    dailyProgressCircle: document.getElementById('daily-progress-circle'),
    dailyProgressVal: document.getElementById('daily-progress-val'),
    dailyCompletedText: document.getElementById('daily-completed-text'),
    streakCount: document.getElementById('streak-count'),
    congregationBar: document.getElementById('congregation-bar'),
    congregationVal: document.getElementById('congregation-val'),
    weeklyChart: document.getElementById('weekly-chart'),
    toastContainer: document.getElementById('toast-container')
};

// Initialize App
async function initApp() {
    state.currentDateStr = getFormattedDate(new Date());
    els.dateDisplay.textContent = new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    
    checkNotificationStatus();
    loadLocalData();
    
    els.notifyBtn.addEventListener('click', toggleNotifications);
    
    await initLocationAndTimes();
    
    renderDashboard();
    updateAnalytics();
    
    // Start timers
    setInterval(updateCountdown, 1000);
    setInterval(checkPrayerNotifications, 60000); // Check every minute
}

// Helpers
function getFormattedDate(dateObj) {
    const d = new Date(dateObj);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function convertTo12Hour(time24) {
    let [hours, minutes] = time24.split(':');
    let h = parseInt(hours, 10);
    const ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return `${h}:${minutes} ${ampm}`;
}

// Data Management
function loadLocalData() {
    if (!localStorage.getItem('prayerTrackerData')) {
        localStorage.setItem('prayerTrackerData', JSON.stringify({}));
    }
}

function getDayData(dateStr) {
    const data = JSON.parse(localStorage.getItem('prayerTrackerData')) || {};
    if (!data[dateStr]) {
        data[dateStr] = { Fajr: null, Dhuhr: null, Asr: null, Maghrib: null, Isha: null };
        localStorage.setItem('prayerTrackerData', JSON.stringify(data));
    }
    return data[dateStr];
}

function savePrayerStatus(prayerName, status) {
    const data = JSON.parse(localStorage.getItem('prayerTrackerData'));
    if (!data[state.currentDateStr]) {
        data[state.currentDateStr] = { Fajr: null, Dhuhr: null, Asr: null, Maghrib: null, Isha: null };
    }
    
    // Toggle off if clicking the same status
    if (data[state.currentDateStr][prayerName] === status) {
        data[state.currentDateStr][prayerName] = null;
    } else {
        data[state.currentDateStr][prayerName] = status;
    }
    
    localStorage.setItem('prayerTrackerData', JSON.stringify(data));
    
    renderDashboard();
    updateAnalytics();
}

// Location & API
async function initLocationAndTimes() {
    return new Promise((resolve) => {
        if ("geolocation" in navigator) {
            navigator.geolocation.getCurrentPosition(
                async (position) => {
                    state.location.lat = position.coords.latitude;
                    state.location.lng = position.coords.longitude;
                    state.location.status = "Location Found";
                    els.locationText.textContent = "Location Active";
                    els.locationStatus.style.color = "#10b981";
                    await fetchPrayerTimes();
                    resolve();
                },
                async (error) => {
                    console.warn("Geolocation denied or error, using default.", error);
                    state.location.status = "Default (Mecca)";
                    els.locationText.textContent = "Default Location";
                    await fetchPrayerTimes();
                    resolve();
                }
            );
        } else {
            els.locationText.textContent = "Geolocation Unavailable";
            fetchPrayerTimes().then(resolve);
        }
    });
}

async function fetchPrayerTimes() {
    try {
        const timestamp = Math.floor(Date.now() / 1000);
        // Method 2: Islamic Society of North America (ISNA) - commonly used
        const res = await fetch(`https://api.aladhan.com/v1/timings/${timestamp}?latitude=${state.location.lat}&longitude=${state.location.lng}&method=2`);
        const data = await res.json();
        
        if (data.code === 200) {
            state.prayerTimes = {
                Fajr: data.data.timings.Fajr,
                Dhuhr: data.data.timings.Dhuhr,
                Asr: data.data.timings.Asr,
                Maghrib: data.data.timings.Maghrib,
                Isha: data.data.timings.Isha
            };
            updateCountdown();
        }
    } catch (error) {
        console.error("Error fetching prayer times:", error);
        showToast("Error fetching prayer times. Please check connection.");
    }
}

// Rendering
function renderDashboard() {
    if (!state.prayerTimes) return;
    
    els.prayersGrid.innerHTML = '';
    const dayData = getDayData(state.currentDateStr);
    
    prayersList.forEach(prayer => {
        const time24 = state.prayerTimes[prayer];
        const time12 = convertTo12Hour(time24);
        const currentStatus = dayData[prayer];
        
        const card = document.createElement('div');
        card.className = `prayer-card glass-panel ${currentStatus ? 'completed' : ''}`;
        
        card.innerHTML = `
            <div class="card-header">
                <span class="prayer-name">${prayer}</span>
                <span class="prayer-time">${time12}</span>
            </div>
            <div class="prayer-actions">
                <button class="action-btn ${currentStatus === 'home' ? 'active' : ''}" data-prayer="${prayer}" data-status="home">في البيت</button>
                <button class="action-btn ${currentStatus === 'outside' ? 'active' : ''}" data-prayer="${prayer}" data-status="outside">برا</button>
                <button class="action-btn ${currentStatus === 'congregation' ? 'active' : ''}" data-prayer="${prayer}" data-status="congregation">جماعة</button>
            </div>
        `;
        
        const buttons = card.querySelectorAll('.action-btn');
        buttons.forEach(btn => {
            btn.addEventListener('click', (e) => {
                const pName = e.target.getAttribute('data-prayer');
                const stat = e.target.getAttribute('data-status');
                savePrayerStatus(pName, stat);
            });
        });
        
        els.prayersGrid.appendChild(card);
    });
}

function updateAnalytics() {
    const data = JSON.parse(localStorage.getItem('prayerTrackerData')) || {};
    const todayData = data[state.currentDateStr] || {};
    
    // Daily Progress
    let completedCount = 0;
    let congregationCount = 0;
    
    prayersList.forEach(p => {
        if (todayData[p]) completedCount++;
        if (todayData[p] === 'congregation') congregationCount++;
    });
    
    const dailyPercent = (completedCount / 5) * 100;
    const offset = 283 - (283 * dailyPercent) / 100;
    els.dailyProgressCircle.style.strokeDashoffset = offset;
    els.dailyProgressVal.textContent = `${Math.round(dailyPercent)}%`;
    els.dailyCompletedText.textContent = `${completedCount} / 5 Prayers`;
    
    // Congregation Stat
    const congPercent = completedCount === 0 ? 0 : (congregationCount / completedCount) * 100;
    els.congregationBar.style.width = `${congPercent}%`;
    els.congregationVal.textContent = `${Math.round(congPercent)}%`;
    
    // Calculate Streak
    calculateStreak(data);
    
    // Render Weekly Chart
    renderWeeklyChart(data);
}

function calculateStreak(allData) {
    let streak = 0;
    let checkDate = new Date();
    
    while (true) {
        const dStr = getFormattedDate(checkDate);
        const dayData = allData[dStr];
        
        if (!dayData) break;
        
        let dayCompleted = 0;
        prayersList.forEach(p => { if (dayData[p]) dayCompleted++; });
        
        // If we check today and it's not complete, don't break streak yet if they still have time, 
        // but for simplicity, a streak is days with all 5 prayers. 
        // If today is < 5, but yesterday was 5, streak is yesterday's streak.
        if (dayCompleted === 5) {
            streak++;
            checkDate.setDate(checkDate.getDate() - 1);
        } else if (dStr === state.currentDateStr) {
            // Today is incomplete, check yesterday
            checkDate.setDate(checkDate.getDate() - 1);
        } else {
            break;
        }
    }
    
    els.streakCount.textContent = `${streak} Days`;
    
    if (streak > 0) {
        document.querySelector('.streak-icon').style.color = '#ef4444'; // Hot red
    } else {
        document.querySelector('.streak-icon').style.color = '#64748b'; // Muted
    }
}

function renderWeeklyChart(allData) {
    els.weeklyChart.innerHTML = '';
    
    for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const dStr = getFormattedDate(d);
        const dayData = allData[dStr] || {};
        
        let completed = 0;
        prayersList.forEach(p => { if (dayData[p]) completed++; });
        
        const heightPercent = (completed / 5) * 100;
        const dayName = d.toLocaleDateString('en-US', { weekday: 'short' });
        
        const barContainer = document.createElement('div');
        barContainer.className = 'chart-bar-container';
        
        barContainer.innerHTML = `
            <div class="chart-bar ${completed === 5 ? 'perfect' : ''}" style="height: ${heightPercent}%" title="${completed}/5 Prayers"></div>
            <span class="chart-label">${dayName[0]}</span>
        `;
        
        els.weeklyChart.appendChild(barContainer);
    }
}

// Countdown & Notifications
function updateCountdown() {
    if (!state.prayerTimes) return;
    
    const now = new Date();
    const currentHours = now.getHours();
    const currentMinutes = now.getMinutes();
    const currentSeconds = now.getSeconds();
    const currentTimeVal = currentHours * 60 * 60 + currentMinutes * 60 + currentSeconds;
    
    let nextPrayer = null;
    let nextTimeVal = null;
    
    for (const prayer of prayersList) {
        const timeStr = state.prayerTimes[prayer];
        const [h, m] = timeStr.split(':').map(Number);
        const pTimeVal = h * 60 * 60 + m * 60;
        
        if (pTimeVal > currentTimeVal) {
            nextPrayer = prayer;
            nextTimeVal = pTimeVal;
            break;
        }
    }
    
    // If all prayers today are done, next is Fajr tomorrow
    if (!nextPrayer) {
        nextPrayer = 'Fajr';
        const [h, m] = state.prayerTimes['Fajr'].split(':').map(Number);
        nextTimeVal = (24 * 60 * 60) + (h * 60 * 60 + m * 60);
    }
    
    els.nextPrayerName.textContent = nextPrayer;
    
    let diff = nextTimeVal - currentTimeVal;
    const hLeft = Math.floor(diff / 3600);
    diff %= 3600;
    const mLeft = Math.floor(diff / 60);
    const sLeft = diff % 60;
    
    els.timeRemaining.textContent = `-${String(hLeft).padStart(2, '0')}:${String(mLeft).padStart(2, '0')}:${String(sLeft).padStart(2, '0')}`;
}

function checkNotificationStatus() {
    if ("Notification" in window) {
        if (Notification.permission === "granted") {
            state.notificationsEnabled = true;
            els.notifyBtn.classList.add('active');
        }
    }
}

function toggleNotifications() {
    if (!("Notification" in window)) {
        showToast("This browser does not support desktop notification");
        return;
    }
    
    if (Notification.permission === "granted") {
        // Toggle logical state if already granted
        state.notificationsEnabled = !state.notificationsEnabled;
        els.notifyBtn.classList.toggle('active', state.notificationsEnabled);
        showToast(state.notificationsEnabled ? "Notifications Enabled" : "Notifications Muted");
    } else if (Notification.permission !== "denied") {
        Notification.requestPermission().then((permission) => {
            if (permission === "granted") {
                state.notificationsEnabled = true;
                els.notifyBtn.classList.add('active');
                showToast("Notifications Enabled");
            }
        });
    } else {
        showToast("Please allow notifications in browser settings.");
    }
}

function checkPrayerNotifications() {
    if (!state.notificationsEnabled || !state.prayerTimes) return;
    
    const now = new Date();
    const currentH = String(now.getHours()).padStart(2, '0');
    const currentM = String(now.getMinutes()).padStart(2, '0');
    const currentTimeStr = `${currentH}:${currentM}`;
    
    prayersList.forEach(prayer => {
        if (state.prayerTimes[prayer] === currentTimeStr) {
            new Notification("Prayer Time", {
                body: `It is time for ${prayer} prayer.`,
                icon: "https://cdn-icons-png.flaticon.com/512/3073/3073995.png"
            });
        }
    });
}

function showToast(message) {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.innerHTML = `<i class="fa-solid fa-circle-info"></i> <span>${message}</span>`;
    
    els.toastContainer.appendChild(toast);
    
    // Trigger animation
    setTimeout(() => toast.classList.add('show'), 10);
    
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

// Start
document.addEventListener('DOMContentLoaded', initApp);
