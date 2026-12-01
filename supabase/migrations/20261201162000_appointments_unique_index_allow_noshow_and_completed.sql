-- Alinha o índice único parcial de agendamentos com a regra de negócio da API
-- (/api/appointments/manual), permitindo encaixe/reagendamento em horários onde
-- o registro anterior está como CANCELLED, NO_SHOW ou COMPLETED sem remover o histórico.

DROP INDEX IF EXISTS public.appointments_doctor_id_appointment_date_appointment_time_key;

CREATE UNIQUE INDEX appointments_doctor_id_appointment_date_appointment_time_key
ON public.appointments USING btree (doctor_id, appointment_date, appointment_time)
WHERE (
  status <> 'CANCELLED'::public.appointment_status
  AND status <> 'NO_SHOW'::public.appointment_status
  AND status <> 'COMPLETED'::public.appointment_status
  AND (
    appointment_type IS NULL
    OR (appointment_type)::text <> 'BLOCK'::text
  )
);
