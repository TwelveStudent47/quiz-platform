const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? {
    rejectUnauthorized: false
  } : false
});

/**
 * Reserve one generation from the monthly quota (3/month for free tier).
 * A single UPDATE checks and increments, so parallel requests cannot exceed the limit.
 * If the generation fails, give it back with refundAIQuota().
 */
async function reserveAIQuota(req, res, next) {
  try {
    const userId = req.user.id;

    await pool.query(
      'INSERT INTO user_subscriptions (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING',
      [userId]
    );

    const { rowCount } = await pool.query(
      `UPDATE user_subscriptions
       SET ai_quota_used = CASE WHEN quota_reset_date <= CURRENT_DATE THEN 1 ELSE ai_quota_used + 1 END,
           quota_reset_date = CASE WHEN quota_reset_date <= CURRENT_DATE
             THEN DATE_TRUNC('month', CURRENT_DATE + INTERVAL '1 month') ELSE quota_reset_date END,
           updated_at = CURRENT_TIMESTAMP
       WHERE user_id = $1 AND ai_quota_monthly > 0
         AND (quota_reset_date <= CURRENT_DATE OR ai_quota_used < ai_quota_monthly)`,
      [userId]
    );

    if (rowCount === 0) {
      // Get quota info for error message
      const { rows: quotaRows } = await pool.query(
        `SELECT ai_quota_monthly, ai_quota_used, quota_reset_date, plan
         FROM user_subscriptions
         WHERE user_id = $1`,
        [userId]
      );

      const quota = quotaRows[0];
      const resetDate = new Date(quota.quota_reset_date).toLocaleDateString('hu-HU');

      return res.status(429).json({
        error: 'AI Quota Exceeded',
        message: `Elérted a havi ${quota.ai_quota_monthly} ingyenes AI teszt limitet.`,
        details: {
          plan: quota.plan,
          used: quota.ai_quota_used,
          limit: quota.ai_quota_monthly,
          resetDate: resetDate
        }
      });
    }

    // Reserved - continue
    next();

  } catch (err) {
    console.error('❌ AI Quota Check Error:', err);
    res.status(500).json({ 
      error: 'Failed to check AI quota',
      message: 'Hiba történt a limit ellenőrzése során'
    });
  }
}

/**
 * Give back a reserved generation after a failure
 */
async function refundAIQuota(userId) {
  try {
    await pool.query(
      'UPDATE user_subscriptions SET ai_quota_used = GREATEST(ai_quota_used - 1, 0) WHERE user_id = $1',
      [userId]
    );
  } catch (err) {
    console.error('❌ Failed to refund AI quota:', err);
  }
}

/**
 * Log AI usage after successful generation (the quota was already reserved)
 */
async function logAIUsage(userId, metadata = {}) {
  try {
    await pool.query(
      `INSERT INTO ai_usage (user_id, usage_type, tokens_used, cost_usd, metadata)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        userId,
        'quiz_generation',
        metadata.tokensUsed || null,
        metadata.costUsd || null,
        JSON.stringify(metadata)
      ]
    );

    console.log(`✅ AI usage logged for user ${userId}`);
  } catch (err) {
    console.error('❌ Failed to log AI usage:', err);
  }
}

/**
 * Get user's AI usage stats
 */
async function getAIUsageStats(userId) {
  try {
    const { rows } = await pool.query(
      `SELECT 
        s.plan,
        s.ai_quota_monthly as quota_limit,
        s.ai_quota_used as quota_used,
        s.quota_reset_date as reset_date,
        (s.ai_quota_monthly - s.ai_quota_used) as remaining,
        COUNT(u.id) as total_generations,
        COALESCE(SUM(u.tokens_used), 0) as total_tokens,
        COALESCE(SUM(u.cost_usd), 0) as total_cost
       FROM user_subscriptions s
       LEFT JOIN ai_usage u ON u.user_id = s.user_id 
         AND u.created_at >= DATE_TRUNC('month', CURRENT_DATE)
       WHERE s.user_id = $1
       GROUP BY s.plan, s.ai_quota_monthly, s.ai_quota_used, s.quota_reset_date`,
      [userId]
    );

    if (rows.length === 0) {
      // No subscription yet - return defaults
      return {
        plan: 'free',
        quota_limit: 3,
        quota_used: 0,
        remaining: 3,
        reset_date: new Date(new Date().getFullYear(), new Date().getMonth() + 1, 1),
        total_generations: 0,
        total_tokens: 0,
        total_cost: 0
      };
    }

    return rows[0];
  } catch (err) {
    console.error('❌ Failed to get AI usage stats:', err);
    throw err;
  }
}

module.exports = {
  reserveAIQuota,
  refundAIQuota,
  logAIUsage,
  getAIUsageStats
};