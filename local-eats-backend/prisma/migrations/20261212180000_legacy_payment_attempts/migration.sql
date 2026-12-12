-- Import the authoritative legacy payment summary exactly once. No external provider
-- settlement is inferred, and no existing attempt, identifier, money or state is changed.
INSERT INTO payment_attempts(id,payment_id,idempotency_key,status,provider_payment_id,amount,currency,expires_at,created_at,updated_at)
SELECT md5(p.id || '/legacy-attempt-v1')::uuid::text,p.id,'legacy-import-v1',p.status,p.provider_payment_id,p.amount,p.currency,p.created_at+interval '15 minutes',p.created_at,p.updated_at
FROM payments p WHERE NOT EXISTS(SELECT 1 FROM payment_attempts a WHERE a.payment_id=p.id)
ON CONFLICT DO NOTHING;

-- MOCK is an explicitly local simulator, so its persisted historical facts can be
-- restored. Unknown/missing/ambiguous references stay unsupported at runtime (409).
-- This never creates a fact for STRIPE, LIQPAY or WAYFORPAY.
INSERT INTO mock_provider_transactions(id,attempt_id,payment_id,amount,currency,status,updated_at)
SELECT a.provider_payment_id,a.id,p.id,a.amount,a.currency,a.status,a.updated_at
FROM payment_attempts a JOIN payments p ON p.id=a.payment_id
WHERE a.idempotency_key='legacy-import-v1' AND p.provider='MOCK'
AND a.provider_payment_id IS NOT NULL AND length(a.provider_payment_id)>0
AND (SELECT count(*) FROM payments other WHERE other.provider='MOCK' AND other.provider_payment_id=a.provider_payment_id)=1
ON CONFLICT DO NOTHING;

-- A pending MOCK with a known unique reference is reconciled, never charged again.
-- Missing/ambiguous references are explicitly reconciliation-required at runtime.
-- No legacy row can enqueue CREATE, including local MOCK. CASH awaits collection.
INSERT INTO payment_operations(id,attempt_id,kind,available_at)
SELECT md5(a.id || '/legacy-operation-v1')::uuid::text,a.id,'RECONCILE',CURRENT_TIMESTAMP
FROM payment_attempts a JOIN payments p ON p.id=a.payment_id
WHERE a.idempotency_key='legacy-import-v1' AND a.status='PENDING' AND p.provider='MOCK'
AND a.provider_payment_id IS NOT NULL
AND EXISTS(SELECT 1 FROM mock_provider_transactions t WHERE t.attempt_id=a.id AND t.id=a.provider_payment_id)
ON CONFLICT DO NOTHING;

-- Repair the prior local late-callback inconsistency only where a durable verified
-- settlement callback already exists. REFUNDED facts remain terminal.
UPDATE mock_provider_transactions t SET status='PAID',updated_at=CURRENT_TIMESTAMP
FROM payment_attempts a JOIN payments p ON p.id=a.payment_id
WHERE t.attempt_id=a.id AND t.payment_id=p.id AND p.provider='MOCK'
AND t.id=a.provider_payment_id AND t.amount=a.amount AND t.currency=a.currency
AND a.status='PAID' AND t.status NOT IN ('PAID','REFUNDED')
AND EXISTS(SELECT 1 FROM payment_callbacks c WHERE c.attempt_id=a.id AND c.status='PAID');
