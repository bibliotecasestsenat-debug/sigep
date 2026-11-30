-- Migration: Portal da Empresa
-- Adiciona suporte a usuários do tipo 'empresa' com acesso filtrado por CNPJ

-- 1. Adicionar 'empresa' ao enum de perfil (se ainda não existir)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum
    WHERE enumlabel = 'empresa'
    AND enumtypid = (SELECT oid FROM pg_type WHERE typname = 'perfil')
  ) THEN
    ALTER TYPE perfil ADD VALUE 'empresa';
  END IF;
END$$;

-- 2. Adicionar coluna cnpj na tabela usuarios (para usuários empresa)
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS cnpj TEXT;

-- 3. RLS: empresa só vê alunos do seu próprio CNPJ
-- Policy para SELECT na tabela alunos
CREATE POLICY IF NOT EXISTS "empresa_ve_seus_alunos"
ON alunos FOR SELECT
TO authenticated
USING (
  (SELECT perfil FROM usuarios WHERE id = auth.uid()) != 'empresa'
  OR
  cnpj_contratante = (SELECT cnpj FROM usuarios WHERE id = auth.uid())
);

-- 4. RLS: empresa só vê frequências dos seus alunos
CREATE POLICY IF NOT EXISTS "empresa_ve_frequencias_seus_alunos"
ON frequencias FOR SELECT
TO authenticated
USING (
  (SELECT perfil FROM usuarios WHERE id = auth.uid()) != 'empresa'
  OR
  aluno_id IN (
    SELECT id FROM alunos
    WHERE cnpj_contratante = (SELECT cnpj FROM usuarios WHERE id = auth.uid())
  )
);

-- 5. RLS: empresa vê advertências dos seus alunos
CREATE POLICY IF NOT EXISTS "empresa_ve_advertencias_seus_alunos"
ON advertencias FOR SELECT
TO authenticated
USING (
  (SELECT perfil FROM usuarios WHERE id = auth.uid()) != 'empresa'
  OR
  aluno_id IN (
    SELECT id FROM alunos
    WHERE cnpj_contratante = (SELECT cnpj FROM usuarios WHERE id = auth.uid())
  )
);

-- 6. RLS: empresa vê suspensões dos seus alunos
CREATE POLICY IF NOT EXISTS "empresa_ve_suspensoes_seus_alunos"
ON suspensoes FOR SELECT
TO authenticated
USING (
  (SELECT perfil FROM usuarios WHERE id = auth.uid()) != 'empresa'
  OR
  aluno_id IN (
    SELECT id FROM alunos
    WHERE cnpj_contratante = (SELECT cnpj FROM usuarios WHERE id = auth.uid())
  )
);
