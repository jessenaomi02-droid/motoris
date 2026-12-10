
const pool = require('../config/db');

// GET /api/reports/dashboard
exports.dashboard = async (req, res, next) => {
  try {
    const [
      vehiclesResult,
      tripsResult,
      fuelResult,
      maintenanceResult,
      faultsResult,
      recentFaultsResult,
      documentsResult,
      upcomingDocumentsResult,
      servicesResult,
      monthlyResult,
    ] = await Promise.all([

      // Vehicle statistics
      pool.query(`
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE status = 'inactive')::int AS inactive,
          COUNT(*) FILTER (WHERE status = 'active')::int AS active,
          COUNT(*) FILTER (WHERE status = 'unavailable')::int AS unavailable,
          COUNT(*) FILTER (WHERE status = 'under_maintenance')::int AS under_maintenance,
          COUNT(*) FILTER (
            WHERE status = 'active'
            AND id NOT IN (
              SELECT vehicle_id
              FROM trips
              WHERE departure_time IS NOT NULL
              AND arrival_time IS NULL
            )
          )::int AS available,
          COUNT(*) FILTER (
            WHERE id IN (
              SELECT vehicle_id
              FROM trips
              WHERE departure_time IS NOT NULL
              AND arrival_time IS NULL
            )
          )::int AS in_progress
        FROM vehicles
      `),

      // Trip statistics
      pool.query(`
        SELECT
          COUNT(*) FILTER (
            WHERE departure_time IS NOT NULL
            AND arrival_time IS NULL
          )::int AS in_progress,
          COUNT(*) FILTER (
            WHERE departure_time >= date_trunc('month', CURRENT_DATE)
          )::int AS this_month,
          COUNT(*)::int AS total
        FROM trips
      `),

      // Fuel statistics for this month
      pool.query(`
        SELECT
          COALESCE(SUM(cost), 0)::numeric AS this_month_cost,
          COALESCE(SUM(quantity), 0)::numeric AS this_month_litres
        FROM fuel_logs
        WHERE date >= date_trunc('month', CURRENT_DATE)
          AND date < date_trunc('month', CURRENT_DATE) + INTERVAL '1 month'
      `),

      // Maintenance spending this month
      pool.query(`
        SELECT
          COALESCE(SUM(total_cost), 0)::numeric AS this_month_cost
        FROM maintenance
        WHERE date >= date_trunc('month', CURRENT_DATE)
          AND date < date_trunc('month', CURRENT_DATE) + INTERVAL '1 month'
      `),

      // Pending faults
      pool.query(`
        SELECT COUNT(*)::int AS pending
        FROM incidents
        WHERE status IN ('pending_inspection', 'in_repair')
      `),

      // Recent faults
      pool.query(`
        SELECT
          i.*,
          v.registration_no
        FROM incidents i
        LEFT JOIN vehicles v ON v.id = i.vehicle_id
        ORDER BY i.reported_at DESC
        LIMIT 5
      `),

      // Document expiry statistics
      pool.query(`
        SELECT
          COUNT(*) FILTER (
            WHERE expiry_date < CURRENT_DATE
          )::int AS expired,
          COUNT(*) FILTER (
            WHERE expiry_date >= CURRENT_DATE
            AND expiry_date <= CURRENT_DATE + INTERVAL '30 days'
          )::int AS expiring_soon
        FROM documents
      `),

      // Upcoming documents
      pool.query(`
        SELECT
          d.*,
          v.registration_no
        FROM documents d
        LEFT JOIN vehicles v ON v.id = d.vehicle_id
        WHERE d.expiry_date >= CURRENT_DATE
          AND d.expiry_date <= CURRENT_DATE + INTERVAL '30 days'
        ORDER BY d.expiry_date ASC
        LIMIT 5
      `),

      // Services due within 30 days or overdue
      pool.query(`
        SELECT
          m.*,
          v.registration_no
        FROM maintenance m
        LEFT JOIN vehicles v ON v.id = m.vehicle_id
        WHERE m.next_service_date IS NOT NULL
          AND m.next_service_date <= CURRENT_DATE + INTERVAL '30 days'
        ORDER BY m.next_service_date ASC
        LIMIT 5
      `),

      // Monthly fuel and maintenance chart (last 6 months)
      pool.query(`
        SELECT
          TO_CHAR(months.month, 'Mon YYYY') AS label,
          COALESCE(fuel.amount, 0)::numeric AS fuel,
          COALESCE(maintenance.amount, 0)::numeric AS maintenance
        FROM generate_series(
          date_trunc('month', CURRENT_DATE) - INTERVAL '5 months',
          date_trunc('month', CURRENT_DATE),
          INTERVAL '1 month'
        ) AS months(month)
        LEFT JOIN (
          SELECT
            date_trunc('month', date) AS month,
            SUM(cost) AS amount
          FROM fuel_logs
          GROUP BY date_trunc('month', date)
        ) fuel ON fuel.month = months.month
        LEFT JOIN (
          SELECT
            date_trunc('month', date) AS month,
            SUM(total_cost) AS amount
          FROM maintenance
          GROUP BY date_trunc('month', date)
        ) maintenance ON maintenance.month = months.month
        ORDER BY months.month ASC
      `),
    ]);

    const vehicles = vehiclesResult.rows[0];
    const trips = tripsResult.rows[0];
    const fuel = fuelResult.rows[0];
    const maintenance = maintenanceResult.rows[0];
    const faults = faultsResult.rows[0];
    const documents = documentsResult.rows[0];

    res.json({
      vehicles,
      trips,
      fuel,
      maintenance,
      faults: {
        pending: faults.pending,
        recent: recentFaultsResult.rows,
      },
      documents: {
        expired: documents.expired,
        expiring_soon: documents.expiring_soon,
        upcoming: upcomingDocumentsResult.rows,
      },
      services: {
        due: servicesResult.rows,
      },
      monthly: monthlyResult.rows,
    });
  } catch (err) {
    next(err);
  }
};
