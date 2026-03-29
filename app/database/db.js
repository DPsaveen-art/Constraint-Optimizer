const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const dbPath = path.join(__dirname, 'constraint_optimizer.sqlite');

const db = new sqlite3.Database(dbPath);

function init() {
  return new Promise((resolve, reject) => {
    db.serialize(() => {
      // Runs table
      db.run(`CREATE TABLE IF NOT EXISTS runs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT,
        start_date TEXT,
        weeks_total INTEGER,
        status TEXT DEFAULT 'active',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`);

      // Weeks table
      db.run(`CREATE TABLE IF NOT EXISTS weeks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        run_id INTEGER,
        week_num INTEGER,
        time_budget REAL,
        energy_start REAL,
        money_start REAL,
        attention_budget INTEGER,
        allocation_work REAL,
        allocation_skill REAL,
        allocation_health REAL,
        allocation_relationships REAL,
        allocation_rest REAL,
        allocation_admin REAL,
        shock_type TEXT,
        shock_impact REAL,
        income REAL,
        skill_level REAL,
        health_level REAL,
        stress_level REAL,
        optionality_level REAL,
        money_end REAL,
        energy_end REAL,
        score_optionality REAL,
        score_resilience REAL,
        score_efficiency REAL,
        score_wellbeing REAL,
        score_growth REAL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(run_id) REFERENCES runs(id)
      )`);

      // Settings table
      db.run(`CREATE TABLE IF NOT EXISTS settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        default_weeks INTEGER DEFAULT 12,
        shock_rate REAL DEFAULT 0.2,
        difficulty TEXT DEFAULT 'Normal',
        baseline_strategy TEXT DEFAULT 'safe'
      )`);

      // Achievements table
      db.run(`CREATE TABLE IF NOT EXISTS achievements (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        run_id INTEGER,
        code TEXT,
        unlocked_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(run_id) REFERENCES runs(id)
      )`);

      // Notes table
      db.run(`CREATE TABLE IF NOT EXISTS notes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        run_id INTEGER,
        week_num INTEGER,
        text TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(run_id) REFERENCES runs(id)
      )`);

      // Default settings seed
      db.run(`INSERT OR IGNORE INTO settings (id, default_weeks, shock_rate, difficulty, baseline_strategy) 
              VALUES (1, 12, 0.2, 'Normal', 'safe')`, (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  });
}

const dbHelpers = {
  init,
  all: (query, params = []) => new Promise((resolve, reject) => {
    db.all(query, params, (err, rows) => err ? reject(err) : resolve(rows));
  }),
  get: (query, params = []) => new Promise((resolve, reject) => {
    db.get(query, params, (err, row) => err ? reject(err) : resolve(row));
  }),
  run: (query, params = []) => new Promise((resolve, reject) => {
    db.run(query, params, function(err) {
      err ? reject(err) : resolve({ id: this.lastID, changes: this.changes });
    });
  })
};

module.exports = dbHelpers;
