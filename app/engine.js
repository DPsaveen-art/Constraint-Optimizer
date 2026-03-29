/**
 * Constraint Optimizer OS - Simulation Engine
 */

const DB = require('./database/db');

const DOMAINS = ['work', 'skill', 'health', 'relationships', 'rest', 'admin'];

const DEFAULT_STATE = {
    skill_level: 10,
    health_level: 80,
    stress_level: 10,
    optionality_level: 50,
    money: 1000,
    energy: 100
};

async function simulateWeek(runId, weekNum, allocations, difficulty = 'Normal') {
    // 1. Get previous week state
    let prevState = DEFAULT_STATE;
    if (weekNum > 1) {
        const prevWeek = await DB.get('SELECT * FROM weeks WHERE run_id = ? AND week_num = ?', [runId, weekNum - 1]);
        if (prevWeek) {
            prevState = {
                skill_level: prevWeek.skill_level,
                health_level: prevWeek.health_level,
                stress_level: prevWeek.stress_level,
                optionality_level: prevWeek.optionality_level,
                money: prevWeek.money_end,
                energy: prevWeek.energy_end
            };
        }
    }

    // 2. Constants based on difficulty
    const diffMultiplier = { 'Easy': 0.8, 'Normal': 1.0, 'Hard': 1.3 }[difficulty];
    const decayRate = 0.05 * diffMultiplier;

    // 3. Budgets
    const timeBudget = 168; // Total hours in a week
    const totalAllocated = Object.values(allocations).reduce((a, b) => a + b, 0);

    // 4. Energy & Stress Logic
    let energyDebt = 0;
    if (totalAllocated > timeBudget) {
        energyDebt = (totalAllocated - timeBudget) * 2; // Sleep loss penalty
    }

    // Stress calculation: Overwork + low rest + low health
    let weeklyStress = (totalAllocated / timeBudget) * 20;
    weeklyStress -= (allocations.rest / 20) * 15;
    if (prevState.health_level < 50) weeklyStress += 10;

    const newStress = Math.max(0, Math.min(100, prevState.stress_level + weeklyStress));

    // Decision quality penalty based on stress
    const stochasticity = (newStress / 100) * 0.2 * diffMultiplier;

    // 5. Domain Outcomes

    // Skill: Compounding growth
    const skillGain = (allocations.skill / 40) * Math.log10(prevState.skill_level + 1) * 5;
    const newSkill = prevState.skill_level + skillGain - (prevState.skill_level * decayRate * 0.1);

    // Health: Investment vs Decay
    const healthGain = (allocations.health / 20) * 10;
    const healthLoss = (newStress / 50) * 5 + (decayRate * 10);
    const newHealth = Math.max(0, Math.min(100, prevState.health_level + healthGain - healthLoss));

    // Income: Work * Skill
    const baseIncome = (allocations.work / 40) * (newSkill * 50);
    const volatility = (Math.random() - 0.5) * stochasticity * 2;
    const actualIncome = baseIncome * (1 + volatility);
    const newMoney = prevState.money + actualIncome - 500; // Basic cost of living

    // Optionality & Resilience
    const newOptionality = Math.max(0, Math.min(100, (newSkill * 0.4) + (newMoney / 1000) * 0.2 + (newHealth * 0.4)));

    // 6. Shocks
    let shock = { type: 'None', impact: 0 };
    const settings = await DB.get('SELECT shock_rate FROM settings WHERE id = 1');
    if (Math.random() < settings.shock_rate * diffMultiplier) {
        const shockRoll = Math.random();
        if (shockRoll < 0.3) {
            shock = { type: 'Illness', impact: 15 }; // Health hit
        } else if (shockRoll < 0.6) {
            shock = { type: 'Expense', impact: 1000 }; // Money hit
        } else {
            shock = { type: 'Crisis', impact: 20 }; // Stress hit
        }
    }

    // Apply Shock
    let finalHealth = newHealth;
    let finalMoney = newMoney;
    let finalStress = newStress;

    if (shock.type === 'Illness') finalHealth -= shock.impact;
    if (shock.type === 'Expense') finalMoney -= shock.impact;
    if (shock.type === 'Crisis') finalStress += shock.impact;

    // 7. Scoring
    const scores = {
        optionality: newOptionality,
        resilience: Math.max(0, 100 - finalStress + (finalMoney > 2000 ? 10 : 0)),
        efficiency: (actualIncome / (allocations.work || 1)),
        wellbeing: (finalHealth * 0.7) - (finalStress * 0.3),
        growth: (skillGain * 10)
    };

    // 8. Baseline Comparison (Safe Strategy)
    // Simple baseline: 40 Work, 10 Skill, 10 Health, 10 Relationships, 56 Rest/Life
    const baselineProfit = (40 / 40) * (prevState.skill_level * 50) - 500;
    const relativePerformance = actualIncome - 500 - baselineProfit;

    return {
        state: {
            skill_level: newSkill,
            health_level: finalHealth,
            stress_level: finalStress,
            optionality_level: newOptionality,
            money_end: finalMoney,
            energy_end: Math.max(0, 100 - energyDebt)
        },
        shock,
        income: actualIncome,
        scores,
        relativePerformance
    };
}

module.exports = { simulateWeek };
