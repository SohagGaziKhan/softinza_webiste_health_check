/**
 * Deterministic Scoring Engine
 *
 * Scores are computed with a fixed, transparent formula — the same input
 * always produces the same score, and AI is never involved. This is
 * SoftInza's own scoring rule set; it is NOT a Google score.
 */

const SEVERITY_WEIGHT = { critical: 10, high: 5, medium: 2, low: 1 };

const CATEGORY_WEIGHTS = {
  Performance: 0.16,
  SEO: 0.18,
  Mobile: 0.11,
  Security: 0.13,
  Accessibility: 0.11,
  Technical: 0.09,
  Resources: 0.05,
  Business: 0.07,
  Content: 0.05,
  Social: 0.05,
};

const PENALTY_FACTOR = 4;

function scoreCategory(issues, pageCount) {
  const penalty = issues.reduce((sum, i) => sum + (SEVERITY_WEIGHT[i.severity] || 0), 0);
  const penaltyPerPage = penalty / Math.max(pageCount, 1);
  const score = Math.max(0, 100 - penaltyPerPage * PENALTY_FACTOR);
  return Math.round(score);
}

function weightedOverall(categoryScores) {
  // Only categories that were actually measured count toward the overall
  // score. A category that wasn't run is excluded (not treated as a free
  // 100), and the remaining weights are re-normalized so they sum to 1.
  const measured = Object.keys(categoryScores).filter((c) => CATEGORY_WEIGHTS[c] !== undefined);
  const totalWeight = measured.reduce((sum, c) => sum + CATEGORY_WEIGHTS[c], 0) || 1;
  const weightedSum = measured.reduce(
    (sum, c) => sum + categoryScores[c] * (CATEGORY_WEIGHTS[c] / totalWeight), 0
  );
  return Math.round(weightedSum);
}

function computeScores(issuesByCategory, pageCount, overrides = {}) {
  const categoryScores = {};
  for (const [category, issues] of Object.entries(issuesByCategory)) {
    categoryScores[category] = scoreCategory(issues, pageCount);
  }

  // Direct measurements (e.g. PageSpeed's performance score) override the
  // issue-count-based estimate for that category.
  Object.entries(overrides).forEach(([cat, val]) => {
    if (val !== null && val !== undefined) categoryScores[cat] = val;
  });

  return { overallScore: weightedOverall(categoryScores), categoryScores };
}

/**
 * Explains each score: which issue groups cost the most points and what the
 * score would be if the Critical + High issues were fixed. Fully
 * deterministic; it re-uses the same formula as the score itself.
 */
function buildScoreBreakdown(issuesByCategory, pageCount, overrides = {}) {
  const breakdown = {};
  const afterFix = {};
  const current = {};
  for (const [category, issues] of Object.entries(issuesByCategory)) {
    const direct = overrides[category] !== null && overrides[category] !== undefined;
    const score = direct ? overrides[category] : scoreCategory(issues, pageCount);
    current[category] = score;

    const groups = new Map();
    for (const i of issues) {
      const key = `${i.title}|${i.severity}`;
      const g = groups.get(key) || { title: i.title, severity: i.severity, count: 0, penalty: 0 };
      g.count += 1;
      g.penalty += SEVERITY_WEIGHT[i.severity] || 0;
      groups.set(key, g);
    }
    const reasons = [...groups.values()]
      .map((g) => ({ title: g.title, severity: g.severity, count: g.count, pointsLost: Math.round((g.penalty / Math.max(pageCount, 1)) * PENALTY_FACTOR * 10) / 10 }))
      .sort((a, b) => b.pointsLost - a.pointsLost)
      .slice(0, 5);

    const remaining = issues.filter((i) => !['critical', 'high'].includes(i.severity));
    const potential = direct ? null : scoreCategory(remaining, pageCount);
    afterFix[category] = direct ? score : potential;
    breakdown[category] = {
      score,
      source: direct ? 'Measured on the homepage with a mobile test (Google PageSpeed Insights, or the local Chromium test — see Technical details).' : 'SoftInza rule-based score from detected issues.',
      issueCount: issues.length,
      reasons: direct ? [] : reasons,
      potentialScoreIfCriticalAndHighFixed: potential,
    };
  }
  return { breakdown, overallPotential: weightedOverall(afterFix), overallCurrent: weightedOverall(current) };
}

function countBySeverity(allIssues) {
  const counts = { critical: 0, high: 0, medium: 0, low: 0 };
  allIssues.forEach((i) => {
    if (counts[i.severity] !== undefined) counts[i.severity]++;
  });
  return counts;
}

module.exports = { computeScores, buildScoreBreakdown, countBySeverity, SEVERITY_WEIGHT, CATEGORY_WEIGHTS };
