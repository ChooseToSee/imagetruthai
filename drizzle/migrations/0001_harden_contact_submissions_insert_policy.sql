DROP POLICY IF EXISTS "Anyone can insert contact submissions" ON public.contact_submissions;

CREATE POLICY "Anyone can insert valid contact submissions"
  ON public.contact_submissions
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    read = false
    AND char_length(btrim(name)) BETWEEN 1 AND 255
    AND char_length(btrim(email)) BETWEEN 3 AND 255
    AND btrim(email) ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
    AND char_length(subject) <= 200
    AND char_length(btrim(message)) BETWEEN 1 AND 2000
    AND created_at BETWEEN now() - interval '5 minutes' AND now() + interval '5 minutes'
  );