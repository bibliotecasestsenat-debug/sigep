-- Desempenho (03/12/2026): nas políticas de acesso as funções de perfil eram
-- avaliadas linha por linha (chamadas_pendentes levava 3,7 s com usuário logado).
-- Envolvidas em (select ...), o Postgres calcula uma vez por consulta. Mesma regra.
DO $$
DECLARE
  p record; q text; w text;
  fx text := '(public\.)?(is_adm_ou_coord|get_meu_perfil|is_prof_efetivo|meu_cnpj)\(\)';
BEGIN
  FOR p IN SELECT tablename, policyname, qual, with_check FROM pg_policies WHERE schemaname = 'public' LOOP
    q := p.qual; w := p.with_check;
    IF q IS NOT NULL THEN
      q := regexp_replace(q, fx, '(select public.\2())', 'g');
      q := regexp_replace(q, 'auth\.uid\(\)', '(select auth.uid())', 'g');
    END IF;
    IF w IS NOT NULL THEN
      w := regexp_replace(w, fx, '(select public.\2())', 'g');
      w := regexp_replace(w, 'auth\.uid\(\)', '(select auth.uid())', 'g');
    END IF;
    IF q IS DISTINCT FROM p.qual THEN
      EXECUTE format('ALTER POLICY %I ON public.%I USING (%s)', p.policyname, p.tablename, q);
    END IF;
    IF w IS DISTINCT FROM p.with_check THEN
      EXECUTE format('ALTER POLICY %I ON public.%I WITH CHECK (%s)', p.policyname, p.tablename, w);
    END IF;
  END LOOP;
END $$;
