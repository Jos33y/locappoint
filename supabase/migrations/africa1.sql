-- africa1: a business can join from twenty major African countries as well as Portugal and Nigeria.
--   1. Each country's currency, in one place (country_currency). Zimbabwe prices in US dollars.
--   2. businesses.currency becomes a plain column set from the country by the market trigger. If it is
--      still the generated column from engine-foundation (naira for Nigeria, euro for the rest), the
--      expression is dropped first and every row keeps the value it has.
--   3. Prices and bookings may carry the new currencies. Online payment, receipts and payouts stay
--      euro and naira: the new countries have no market, so their clients pay at the visit.
-- Safe to run again.

BEGIN;

-- 1. The currency of each country a business can join from.
CREATE OR REPLACE FUNCTION public.country_currency(p_country text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE p_country
    WHEN 'PT' THEN 'EUR' WHEN 'NG' THEN 'NGN'
    WHEN 'AO' THEN 'AOA' WHEN 'CM' THEN 'XAF' WHEN 'CV' THEN 'CVE' WHEN 'CI' THEN 'XOF' WHEN 'CD' THEN 'CDF'
    WHEN 'DZ' THEN 'DZD' WHEN 'EG' THEN 'EGP' WHEN 'ET' THEN 'ETB' WHEN 'GH' THEN 'GHS' WHEN 'KE' THEN 'KES'
    WHEN 'MA' THEN 'MAD' WHEN 'MZ' THEN 'MZN' WHEN 'RW' THEN 'RWF' WHEN 'SN' THEN 'XOF' WHEN 'TN' THEN 'TND'
    WHEN 'TZ' THEN 'TZS' WHEN 'UG' THEN 'UGX' WHEN 'ZA' THEN 'ZAR' WHEN 'ZM' THEN 'ZMW' WHEN 'ZW' THEN 'USD'
  END;
$$;

GRANT EXECUTE ON FUNCTION public.country_currency(text) TO anon, authenticated;

-- 2. A plain currency column, kept by the trigger.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
              WHERE table_schema = 'public' AND table_name = 'businesses' AND column_name = 'currency'
                AND is_generated = 'ALWAYS') THEN
    ALTER TABLE public.businesses ALTER COLUMN currency DROP EXPRESSION;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.businesses_market()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.market := coalesce(public.market_for(NEW.country, NEW.city),
                         CASE NEW.country WHEN 'NG' THEN 'ng' WHEN 'PT' THEN 'pt' END);
  NEW.currency := coalesce(public.country_currency(NEW.country), OLD.currency, 'EUR');
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.businesses_market() FROM PUBLIC, anon, authenticated;

-- The trigger also runs when someone sets the currency directly, so it always follows the country.
DROP TRIGGER IF EXISTS businesses_market ON public.businesses;
CREATE TRIGGER businesses_market
  BEFORE INSERT OR UPDATE OF country, city, market, currency ON public.businesses
  FOR EACH ROW EXECUTE FUNCTION public.businesses_market();

UPDATE public.businesses SET currency = currency
 WHERE currency IS DISTINCT FROM coalesce(public.country_currency(country), currency, 'EUR');

-- 3. The currencies a price or a booking may be in.
ALTER TABLE public.businesses DROP CONSTRAINT IF EXISTS businesses_currency;
ALTER TABLE public.businesses ADD CONSTRAINT businesses_currency CHECK (currency IS NULL OR currency IN (
  'EUR', 'NGN', 'AOA', 'XAF', 'CVE', 'XOF', 'CDF', 'DZD', 'EGP', 'ETB', 'GHS', 'KES', 'MAD', 'MZN', 'RWF', 'TND',
  'TZS', 'UGX', 'ZAR', 'ZMW', 'USD'));

ALTER TABLE public.appointments DROP CONSTRAINT IF EXISTS appointments_currency;
ALTER TABLE public.appointments ADD CONSTRAINT appointments_currency CHECK (currency IS NULL OR currency IN (
  'EUR', 'NGN', 'AOA', 'XAF', 'CVE', 'XOF', 'CDF', 'DZD', 'EGP', 'ETB', 'GHS', 'KES', 'MAD', 'MZN', 'RWF', 'TND',
  'TZS', 'UGX', 'ZAR', 'ZMW', 'USD'));

COMMIT;
