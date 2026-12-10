-- La garantía de daños entra y sale de caja (D-38). Misma vista, mismas columnas, cuatro ramas más.
CREATE OR REPLACE VIEW cash_movements AS
SELECT 'PAYMENT'::text AS source, p.id AS source_id, 1 AS sign, p.amount AS amount,
       p.amount AS signed_amount, p.paid_at AS effective_at, p.recorded_at AS recorded_at,
       p.method::text AS method, e.venue_id, p.event_id, p.registered_by_id AS by_id,
       NULL::text AS category, NULL::text AS concept, NULL::text AS beneficiary_name,
       p.status::text AS fact_status
FROM payments p JOIN events e ON e.id = p.event_id
WHERE p.status::text IN ('POSTED', 'REVERSED')
UNION ALL
SELECT 'PAYMENT_REVERSAL', r.id, -1, p.amount, -p.amount, r.at, r.at, p.method::text,
       e.venue_id, p.event_id, r.by_id, NULL, NULL, NULL, 'POSTED'
FROM payment_reversals r
JOIN payments p ON p.id = r.payment_id
JOIN events e ON e.id = p.event_id
UNION ALL
SELECT 'REFUND', f.id, -1, f.amount, -f.amount, f.refunded_at, f.recorded_at, f.method::text,
       e.venue_id, f.event_id, f.by_id, NULL, NULL, NULL, f.status::text
FROM refunds f JOIN events e ON e.id = f.event_id
WHERE f.status::text IN ('POSTED', 'VOIDED')
UNION ALL
SELECT 'REFUND_VOID', v.id, 1, f.amount, f.amount, v.at, v.at, f.method::text,
       e.venue_id, f.event_id, v.by_id, NULL, NULL, NULL, 'POSTED'
FROM refund_voids v
JOIN refunds f ON f.id = v.refund_id
JOIN events e ON e.id = f.event_id
UNION ALL
SELECT 'EXPENSE', x.id, -1, x.amount, -x.amount, x.spent_at, x.recorded_at, x.method::text,
       x.venue_id, x.event_id, x.by_id, x.category::text, x.concept, NULL, x.status::text
FROM expenses x
WHERE x.status::text IN ('POSTED', 'VOIDED')
UNION ALL
SELECT 'EXPENSE_VOID', v.id, 1, x.amount, x.amount, v.at, v.at, x.method::text,
       x.venue_id, x.event_id, v.by_id, x.category::text, x.concept, NULL, 'POSTED'
FROM expense_voids v JOIN expenses x ON x.id = v.expense_id
UNION ALL
SELECT 'COMMISSION_PAYMENT', c.id, -1, c.amount, -c.amount, c.paid_at, c.recorded_at, c.method::text,
       NULL, NULL, c.by_id, NULL, NULL, u.name, c.status::text
FROM commission_payments c JOIN "user" u ON u.id = c.beneficiary_user_id
WHERE c.status::text IN ('POSTED', 'VOIDED')
UNION ALL
SELECT 'COMMISSION_PAYMENT_VOID', v.id, 1, c.amount, c.amount, v.at, v.at, c.method::text,
       NULL, NULL, v.by_id, NULL, NULL, u.name, 'POSTED'
FROM commission_payment_voids v
JOIN commission_payments c ON c.id = v.commission_payment_id
JOIN "user" u ON u.id = c.beneficiary_user_id
UNION ALL
SELECT 'GUARANTEE', g.id, 1, g.amount, g.amount, g.received_at, g.recorded_at, g.method::text,
       e.venue_id, g.event_id, g.registered_by_id, NULL, NULL, NULL,
       CASE g.status::text WHEN 'VOIDED' THEN 'VOIDED' ELSE 'POSTED' END
FROM damage_guarantees g JOIN events e ON e.id = g.event_id
WHERE g.status::text IN ('HELD', 'VOIDED')
UNION ALL
SELECT 'GUARANTEE_VOID', v.id, -1, g.amount, -g.amount, v.at, v.at, g.method::text,
       e.venue_id, g.event_id, v.by_id, NULL, NULL, NULL, 'POSTED'
FROM damage_guarantee_voids v
JOIN damage_guarantees g ON g.id = v.guarantee_id
JOIN events e ON e.id = g.event_id
UNION ALL
SELECT 'GUARANTEE_REFUND', s.id, -1, g.amount - s.retained_amount, s.retained_amount - g.amount,
       s.settled_at, s.recorded_at, s.method::text, e.venue_id, g.event_id, s.by_id,
       NULL, NULL, NULL, s.status::text
FROM damage_guarantee_settlements s
JOIN damage_guarantees g ON g.id = s.guarantee_id
JOIN events e ON e.id = g.event_id
WHERE g.amount > s.retained_amount
UNION ALL
SELECT 'GUARANTEE_REFUND_VOID', v.id, 1, g.amount - s.retained_amount, g.amount - s.retained_amount,
       v.at, v.at, s.method::text, e.venue_id, g.event_id, v.by_id, NULL, NULL, NULL, 'POSTED'
FROM damage_guarantee_settlement_voids v
JOIN damage_guarantee_settlements s ON s.id = v.settlement_id
JOIN damage_guarantees g ON g.id = s.guarantee_id
JOIN events e ON e.id = g.event_id
WHERE g.amount > s.retained_amount;
