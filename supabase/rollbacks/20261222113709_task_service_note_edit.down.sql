-- Rolls back 20261222113709_task_service_note_edit: removes the function. Notes already corrected stay as they are.
begin;

drop function if exists public.update_task_service_note(uuid, text);

commit;
