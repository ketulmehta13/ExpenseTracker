-- Premium money features: category budgets, recurring rules, savings goals and accounts.
--
--   category_budgets  a monthly limit per category (one per user and category)
--   accounts          where money sits (cash, UPI, card, bank) with an opening balance;
--                     transactions.account_id (nullable) says which account a transaction used,
--                     and the account_balances view adds them up
--   recurring_rules   a template (title, amount, type, category, account) repeated weekly or
--                     monthly from next_date. generate_due_recurring() turns due rules into
--                     transactions. It is idempotent: transactions.recurring_rule_id plus a
--                     unique index on (recurring_rule_id, date) means a date is created once,
--                     however many times (or from however many tabs) it runs.
--   savings_goals     name, emoji, target, amount saved so far and an optional deadline
--
-- Every table has ROW LEVEL SECURITY on, with policies scoped to auth.uid(); a trigger stops a
-- transaction pointing at another user's account or rule. The live project still has bigint
-- category ids (fresh projects have uuid), so category_id columns copy the type of
-- categories.id. Re-runnable: safe to run again in the SQL editor.

-- ── Accounts ────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.accounts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
    name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 60),
    kind text NOT NULL DEFAULT 'bank' CHECK (kind IN ('cash', 'upi', 'card', 'bank')),
    opening_balance numeric(12, 2) NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, name)
);

ALTER TABLE public.accounts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage their own accounts" ON public.accounts;
CREATE POLICY "Users manage their own accounts" ON public.accounts
    FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

ALTER TABLE public.transactions
    ADD COLUMN IF NOT EXISTS account_id uuid REFERENCES public.accounts (id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_transactions_account_id ON public.transactions (account_id)
    WHERE account_id IS NOT NULL;

-- ── Category budgets and recurring rules (category_id copies categories.id's type) ──
DO $$
DECLARE
    cat_type text := (
        SELECT format_type(a.atttypid, a.atttypmod) FROM pg_attribute a
        WHERE a.attrelid = 'public.categories'::regclass AND a.attname = 'id'
    );
BEGIN
    EXECUTE format($sql$
        CREATE TABLE IF NOT EXISTS public.category_budgets (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
            category_id %1$s NOT NULL REFERENCES public.categories (id) ON DELETE CASCADE,
            monthly_limit numeric(12, 2) NOT NULL CHECK (monthly_limit > 0),
            created_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz NOT NULL DEFAULT now(),
            UNIQUE (user_id, category_id)
        )$sql$, cat_type);

    EXECUTE format($sql$
        CREATE TABLE IF NOT EXISTS public.recurring_rules (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
            title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 100),
            amount numeric(12, 2) NOT NULL CHECK (amount > 0),
            type text NOT NULL DEFAULT 'EXPENSE' CHECK (type IN ('INCOME', 'EXPENSE')),
            category_id %1$s REFERENCES public.categories (id) ON DELETE SET NULL,
            account_id uuid REFERENCES public.accounts (id) ON DELETE SET NULL,
            frequency text NOT NULL CHECK (frequency IN ('weekly', 'monthly')),
            -- the day of the month a monthly rule falls on (31 means the month's last day)
            anchor_day smallint NOT NULL CHECK (anchor_day BETWEEN 1 AND 31),
            next_date date NOT NULL,
            active boolean NOT NULL DEFAULT true,
            created_at timestamptz NOT NULL DEFAULT now()
        )$sql$, cat_type);
END $$;

CREATE INDEX IF NOT EXISTS idx_category_budgets_user ON public.category_budgets (user_id);
CREATE INDEX IF NOT EXISTS idx_recurring_rules_user_next ON public.recurring_rules (user_id, next_date)
    WHERE active;

ALTER TABLE public.category_budgets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage their own budgets" ON public.category_budgets;
-- The category must be one the user can see: their own or a default one
CREATE POLICY "Users manage their own budgets" ON public.category_budgets
    FOR ALL TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (
        auth.uid() = user_id
        AND EXISTS (SELECT 1 FROM public.categories c
                    WHERE c.id = category_id AND (c.user_id IS NULL OR c.user_id = auth.uid()))
    );

ALTER TABLE public.recurring_rules ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage their own recurring rules" ON public.recurring_rules;
CREATE POLICY "Users manage their own recurring rules" ON public.recurring_rules
    FOR ALL TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (
        auth.uid() = user_id
        AND (category_id IS NULL OR EXISTS (
            SELECT 1 FROM public.categories c
            WHERE c.id = category_id AND (c.user_id IS NULL OR c.user_id = auth.uid())))
        AND (account_id IS NULL OR EXISTS (
            SELECT 1 FROM public.accounts a WHERE a.id = account_id AND a.user_id = auth.uid()))
    );

ALTER TABLE public.transactions
    ADD COLUMN IF NOT EXISTS recurring_rule_id uuid REFERENCES public.recurring_rules (id) ON DELETE SET NULL;
-- One transaction per rule and date: what makes generation idempotent. NULLs never clash,
-- so ordinary transactions are unaffected.
CREATE UNIQUE INDEX IF NOT EXISTS uq_transactions_rule_date ON public.transactions (recurring_rule_id, date);

-- A transaction may only point at the owner's own account and rule
CREATE OR REPLACE FUNCTION public.check_transaction_links() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
    IF NEW.account_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.accounts WHERE id = NEW.account_id AND user_id = NEW.user_id) THEN
        RAISE EXCEPTION 'account not found' USING ERRCODE = '23503';
    END IF;
    IF NEW.recurring_rule_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.recurring_rules WHERE id = NEW.recurring_rule_id AND user_id = NEW.user_id) THEN
        RAISE EXCEPTION 'recurring rule not found' USING ERRCODE = '23503';
    END IF;
    RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_check_transaction_links ON public.transactions;
CREATE TRIGGER trg_check_transaction_links
    BEFORE INSERT OR UPDATE OF account_id, recurring_rule_id, user_id ON public.transactions
    FOR EACH ROW EXECUTE FUNCTION public.check_transaction_links();

-- The date after d for a rule: a week later, or the anchor day of the next month (clamped
-- to the month's length, so a rule on the 31st falls on 28/29 Feb and back on 31 Mar).
CREATE OR REPLACE FUNCTION public.recurring_next_date(d date, frequency text, anchor_day int)
RETURNS date LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE WHEN frequency = 'weekly' THEN d + 7 ELSE (
        SELECT (m + make_interval(days => least(anchor_day,
                   extract(day FROM (m + interval '1 month - 1 day'))::int) - 1))::date
        FROM (SELECT (date_trunc('month', d) + interval '1 month')::date AS m) next_month
    ) END
$$;

-- Creates the caller's due transactions up to p_today (their local date; at most a day
-- ahead of the server's) and moves each rule's next_date past it. Runs as the caller, so
-- RLS applies; at most 120 dates per rule in one call. Returns how many were created.
CREATE OR REPLACE FUNCTION public.generate_due_recurring(p_today date DEFAULT CURRENT_DATE)
RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
    today date := least(p_today, CURRENT_DATE + 1);
    r public.recurring_rules%ROWTYPE;
    d date;
    steps int;
    made int := 0;
    n int;
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN 0;
    END IF;
    FOR r IN SELECT * FROM public.recurring_rules
             WHERE user_id = auth.uid() AND active AND next_date <= today
             FOR UPDATE SKIP LOCKED LOOP
        d := r.next_date;
        steps := 0;
        WHILE d <= today AND steps < 120 LOOP
            INSERT INTO public.transactions
                (user_id, title, amount, type, category_id, account_id, date, is_recurring, recurring_rule_id)
            VALUES (r.user_id, r.title, r.amount, r.type, r.category_id, r.account_id, d, true, r.id)
            ON CONFLICT (recurring_rule_id, date) DO NOTHING;
            GET DIAGNOSTICS n = ROW_COUNT;
            made := made + n;
            d := public.recurring_next_date(d, r.frequency, r.anchor_day);
            steps := steps + 1;
        END LOOP;
        UPDATE public.recurring_rules SET next_date = d WHERE id = r.id;
    END LOOP;
    RETURN made;
END $$;

REVOKE ALL ON FUNCTION public.generate_due_recurring(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.generate_due_recurring(date) TO authenticated;

-- ── Savings goals ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.savings_goals (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
    name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
    emoji text NOT NULL DEFAULT '🎯' CHECK (char_length(emoji) BETWEEN 1 AND 16),
    target_amount numeric(12, 2) NOT NULL CHECK (target_amount > 0),
    saved_amount numeric(12, 2) NOT NULL DEFAULT 0 CHECK (saved_amount >= 0),
    deadline date,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_savings_goals_user ON public.savings_goals (user_id, created_at);

ALTER TABLE public.savings_goals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage their own goals" ON public.savings_goals;
CREATE POLICY "Users manage their own goals" ON public.savings_goals
    FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ── Account balances (security_invoker: each user sees only their own) ─────
CREATE OR REPLACE VIEW public.account_balances WITH (security_invoker = true) AS
SELECT a.id, a.user_id, a.name, a.kind, a.opening_balance, a.created_at,
       a.opening_balance + coalesce(sum(CASE WHEN t.type = 'INCOME' THEN t.amount ELSE -t.amount END), 0)
           AS balance,
       count(t.id)::int AS transaction_count
FROM public.accounts a
LEFT JOIN public.transactions t ON t.account_id = a.id AND t.user_id = a.user_id
GROUP BY a.id;

REVOKE ALL ON public.account_balances FROM anon;
GRANT SELECT ON public.account_balances TO authenticated;
REVOKE ALL ON public.accounts, public.category_budgets, public.recurring_rules, public.savings_goals FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE
    ON public.accounts, public.category_budgets, public.recurring_rules, public.savings_goals TO authenticated;
