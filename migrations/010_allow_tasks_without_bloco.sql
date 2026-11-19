-- Migration 010: Permitir tarefas sem bloco (tarefas avulsas)
-- Torna bloco_id opcional na tabela tasks e usa ON DELETE SET NULL
ALTER TABLE tasks
  ALTER COLUMN bloco_id DROP NOT NULL;

ALTER TABLE tasks
  DROP CONSTRAINT IF EXISTS tasks_bloco_id_fkey;

ALTER TABLE tasks
  ADD CONSTRAINT tasks_bloco_id_fkey
  FOREIGN KEY (bloco_id)
  REFERENCES blocos(id)
  ON DELETE SET NULL;
