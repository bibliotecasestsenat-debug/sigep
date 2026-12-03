-- Segurança (03/12/2026): perfil só a partir de raw_app_meta_data (definido pelo
-- servidor com a chave de serviço). Antes vinha de raw_user_meta_data, que um
-- cadastro público pode preencher. Cadastro sem perfil não ganha acesso.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.raw_app_meta_data ? 'perfil' THEN
    INSERT INTO public.usuarios (id, nome, email, perfil)
    VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'nome', split_part(NEW.email, '@', 1)), NEW.email,
            (NEW.raw_app_meta_data->>'perfil')::public.perfil)
    ON CONFLICT (id) DO NOTHING;
  END IF;
  RETURN NEW;
END $$;
