const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("path");
const DB = require("./database/db");
const Engine = require("./engine");

async function createWindow() {
  await DB.init();

  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    title: "Constraint Optimizer OS",
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  });

  win.loadFile(path.join(__dirname, "../ui/index.html"));
  // win.webContents.openDevTools();
}

// IPC Handlers
ipcMain.handle('runs:create', async (event, { name, weeks_total }) => {
  const result = await DB.run(
    'INSERT INTO runs (name, weeks_total, status) VALUES (?, ?, ?)',
    [name, weeks_total, 'active']
  );
  return result.id;
});

ipcMain.handle('runs:list', async () => {
  return await DB.all('SELECT * FROM runs ORDER BY created_at DESC');
});

ipcMain.handle('runs:get', async (event, runId) => {
  const run = await DB.get('SELECT * FROM runs WHERE id = ?', [runId]);
  const weeks = await DB.all('SELECT * FROM weeks WHERE run_id = ? ORDER BY week_num ASC', [runId]);
  return { run, weeks };
});

ipcMain.handle('weeks:submitAllocation', async (event, { runId, weekNum, allocations }) => {
  const settings = await DB.get('SELECT * FROM settings WHERE id = 1');
  const result = await Engine.simulateWeek(runId, weekNum, allocations, settings.difficulty);

  await DB.run(`
    INSERT INTO weeks (
      run_id, week_num, 
      time_budget, energy_start, money_start, attention_budget,
      allocation_work, allocation_skill, allocation_health, allocation_relationships, allocation_rest, allocation_admin,
      shock_type, shock_impact,
      income, skill_level, health_level, stress_level, optionality_level, money_end, energy_end,
      score_optionality, score_resilience, score_efficiency, score_wellbeing, score_growth
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, [
    runId, weekNum,
    168, 100, 0, 4, // placeholders for start budgets (will improve if needed)
    allocations.work, allocations.skill, allocations.health, allocations.relationships, allocations.rest, allocations.admin,
    result.shock.type, result.shock.impact,
    result.income, result.state.skill_level, result.state.health_level, result.state.stress_level, result.state.optionality_level, result.state.money_end, result.state.energy_end,
    result.scores.optionality, result.scores.resilience, result.scores.efficiency, result.scores.wellbeing, result.scores.growth
  ]);

  if (weekNum === 12) { // Assuming default 12, should check run.weeks_total
    await DB.run('UPDATE runs SET status = "completed" WHERE id = ?', [runId]);
  }

  return result;
});

ipcMain.handle('settings:get', async () => {
  return await DB.get('SELECT * FROM settings WHERE id = 1');
});

ipcMain.handle('settings:update', async (event, settings) => {
  await DB.run(
    'UPDATE settings SET shock_rate = ?, difficulty = ?, baseline_strategy = ? WHERE id = 1',
    [settings.shock_rate, settings.difficulty, settings.baseline_strategy]
  );
  return { success: true };
});

app.whenReady().then(createWindow);

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
