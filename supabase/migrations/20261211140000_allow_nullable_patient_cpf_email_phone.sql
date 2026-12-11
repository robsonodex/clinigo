-- Permite cadastro e edição de pacientes com CPF, e-mail e telefone opcionais (NULL),
-- alinhando o banco de dados aos formulários de cadastro completo e cadastro rápido.
-- A constraint UNIQUE (clinic_id, cpf) no PostgreSQL permite múltiplos valores NULL sem colisão.

ALTER TABLE public.patients
    ALTER COLUMN cpf DROP NOT NULL,
    ALTER COLUMN email DROP NOT NULL,
    ALTER COLUMN phone DROP NOT NULL;

ALTER TABLE public.patients
    DROP CONSTRAINT IF EXISTS valid_patient_email;

ALTER TABLE public.patients
    ADD CONSTRAINT valid_patient_email
    CHECK (email IS NULL OR email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$');
