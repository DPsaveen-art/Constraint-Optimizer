const { ipcRenderer } = require('electron');

// State
let currentRun = null;
let currentWeeks = [];
let currentWeekNum = 1;

// DOM Elements
const pages = document.querySelectorAll('.page');
const navItems = document.querySelectorAll('.nav-item');

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
    setupNavigation();
    setupNewRun();
    setupSimulation();
    setupSettings();

    // Look for active runs on startup
    const runs = await ipcRenderer.invoke('runs:list');
    const activeRun = runs.find(r => r.status === 'active');
    if (activeRun) {
        loadRun(activeRun.id);
    } else {
        showPage('new-run');
    }
});

// Navigation logic
function setupNavigation() {
    navItems.forEach(item => {
        item.addEventListener('click', () => {
            const pageId = item.getAttribute('data-page');
            showPage(pageId);
            if (pageId === 'history') loadHistory();
        });
    });
}

function showPage(pageId) {
    pages.forEach(p => p.classList.remove('active'));
    navItems.forEach(n => n.classList.remove('active'));

    document.getElementById(pageId).classList.add('active');
    document.querySelector(`[data-page="${pageId}"]`).classList.add('active');
}

// New Run logic
function setupNewRun() {
    const startBtn = document.getElementById('start-run-btn');
    startBtn.addEventListener('click', async () => {
        const name = document.getElementById('run-name').value || 'Unnamed Run';
        const weeks_total = parseInt(document.getElementById('run-weeks').value);
        const difficulty = document.getElementById('run-difficulty').value;

        // Update global settings first
        await ipcRenderer.invoke('settings:update', {
            difficulty,
            shock_rate: 0.2, // default
            baseline_strategy: 'safe'
        });

        const runId = await ipcRenderer.invoke('runs:create', { name, weeks_total });
        loadRun(runId);
    });
}

// Load an existing/new run
async function loadRun(runId) {
    const { run, weeks } = await ipcRenderer.invoke('runs:get', runId);
    currentRun = run;
    currentWeeks = weeks;
    currentWeekNum = weeks.length + 1;

    updateUI();
    showPage('current-run');
}

// Simulation loop
function setupSimulation() {
    const sliders = document.querySelectorAll('.alloc-slider');
    sliders.forEach(s => {
        s.addEventListener('input', () => {
            document.getElementById(`val-${s.getAttribute('data-domain')}`).textContent = `${s.value}h`;
            updateBudgetInfo();
        });
    });

    const submitBtn = document.getElementById('submit-week-btn');
    submitBtn.addEventListener('click', async () => {
        const allocations = {};
        sliders.forEach(s => {
            allocations[s.getAttribute('data-domain')] = parseFloat(s.value);
        });

        submitBtn.disabled = true;
        submitBtn.textContent = 'Simulating...';

        try {
            const result = await ipcRenderer.invoke('weeks:submitAllocation', {
                runId: currentRun.id,
                weekNum: currentWeekNum,
                allocations
            });

            // Update local state and UI
            currentWeekNum++;
            const { run, weeks } = await ipcRenderer.invoke('runs:get', currentRun.id);
            currentWeeks = weeks;

            showShock(result.shock);
            updateUI();
        } catch (e) {
            console.error(e);
            alert('Simulation error: ' + e.message);
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Execute Week';
        }
    });
}

function updateBudgetInfo() {
    const sliders = document.querySelectorAll('.alloc-slider');
    let total = 0;
    sliders.forEach(s => total += parseFloat(s.value));

    const info = document.getElementById('budget-info');
    info.textContent = `Time Budget: ${total} / 168 hours`;

    const warning = document.getElementById('budget-warning');
    if (total > 168) {
        warning.style.display = 'flex';
        info.style.color = 'var(--danger)';
    } else {
        warning.style.display = 'none';
        info.style.color = 'inherit';
    }
}

function updateUI() {
    if (currentWeeks.length === 0) {
        // Week 1 defaults
        setStats({
            money: 1000,
            health: 80,
            stress: 10,
            skill: 10,
            optionality: 50
        });
        document.getElementById('week-indicator').textContent = `Week 1 / ${currentRun.weeks_total}`;
        return;
    }

    const lastWeek = currentWeeks[currentWeeks.length - 1];
    setStats({
        money: Math.round(lastWeek.money_end),
        health: Math.round(lastWeek.health_level),
        stress: Math.round(lastWeek.stress_level),
        skill: lastWeek.skill_level.toFixed(1),
        optionality: Math.round(lastWeek.score_optionality)
    });

    const deltaEl = document.getElementById('performance-delta');
    const delta = (lastWeek.money_end - (1000 + (currentWeeks.length * -500))); // VERY sample math for display
    deltaEl.textContent = `Outcome vs Baseline: ${delta > 0 ? '+' : ''}$${Math.round(delta)}`;
    deltaEl.className = `badge ${delta > 0 ? 'badge-success' : 'badge-danger'}`;

    document.getElementById('week-indicator').textContent = `Week ${currentWeekNum} / ${currentRun.weeks_total}`;

    if (currentWeekNum > currentRun.weeks_total) {
        document.getElementById('submit-week-btn').disabled = true;
        document.getElementById('submit-week-btn').textContent = 'Run Completed';
    }
}

function setStats(stats) {
    document.getElementById('stat-money').textContent = `$${stats.money.toLocaleString()}`;
    document.getElementById('stat-health').textContent = stats.health;
    document.getElementById('bar-health').style.width = `${stats.health}%`;
    document.getElementById('stat-stress').textContent = stats.stress;
    document.getElementById('bar-stress').style.width = `${stats.stress}%`;
    document.getElementById('stat-skill').textContent = stats.skill;
    document.getElementById('stat-optionality').textContent = stats.optionality;
}

function showShock(shock) {
    const container = document.getElementById('shock-display');
    if (shock.type === 'None') {
        container.innerHTML = '';
        return;
    }

    container.innerHTML = `
    <div class="shock-alert card" style="border-left: 4px solid var(--warning)">
      <h3 style="margin-bottom: 8px; color: var(--warning)">⚠️ SHOCK EVENT: ${shock.type}</h3>
      <p>Impact: ${shock.impact} decrement unit.</p>
    </div>
  `;
}

// History logic
async function loadHistory() {
    const runs = await ipcRenderer.invoke('runs:list');
    const container = document.getElementById('runs-list');
    container.innerHTML = runs.map(run => `
    <div class="card" style="display: flex; justify-content: space-between; align-items: center;">
      <div>
        <h3 style="margin: 0">${run.name}</h3>
        <small style="color: var(--text-secondary)">${new Date(run.created_at).toLocaleDateString()} • ${run.status}</small>
      </div>
      <button class="btn btn-outline" onclick="loadRun(${run.id})">View Report</button>
    </div>
  `).join('');
}

// Settings logic
function setupSettings() {
    const saveBtn = document.getElementById('save-settings-btn');
    saveBtn.addEventListener('click', async () => {
        const shock_rate = parseFloat(document.getElementById('set-shock-rate').value);
        await ipcRenderer.invoke('settings:update', {
            shock_rate,
            difficulty: 'Normal', // fixed for now
            baseline_strategy: 'safe'
        });
        alert('Settings saved');
    });
}
