-- Run second, once the app update is live. Gives everyone a new random 6-digit PIN and
-- logs every device out. The result is the only copy of the new PINs: save it before
-- leaving the page, and send each person only their own. Running it again makes new ones.
BEGIN;

DROP TABLE IF EXISTS pg_temp.new_pins;
CREATE TEMP TABLE new_pins ON COMMIT PRESERVE ROWS AS
SELECT u.name, u.username, a.id AS login_id,
       lpad(((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint) % 1000000)::text, 6, '0') AS pin
FROM public.users u
LEFT JOIN auth.users a ON a.email = lower(u.username) || '@kafe.com';

UPDATE auth.users a
SET encrypted_password = extensions.crypt(n.pin || 'kafe', extensions.gen_salt('bf', 10)),
    updated_at = now()
FROM new_pins n
WHERE a.id = n.login_id;

DELETE FROM auth.sessions s USING new_pins n WHERE s.user_id = n.login_id;

COMMIT;

SELECT name, username,
       CASE WHEN login_id IS NULL THEN 'no login found, unchanged' ELSE pin END AS new_pin
FROM new_pins
ORDER BY name;
