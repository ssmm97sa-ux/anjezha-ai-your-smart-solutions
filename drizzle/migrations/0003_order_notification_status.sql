ALTER TABLE public.orders
  ADD COLUMN notification_status text NOT NULL DEFAULT 'pending' CHECK (notification_status IN ('pending','sent','failed')),
  ADD COLUMN notification_attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN notification_error text,
  ADD COLUMN notification_sent_at timestamptz;