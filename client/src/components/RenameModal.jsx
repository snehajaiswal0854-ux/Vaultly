import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { api, getErrorMessage } from '../lib/api';
import { notifyFilesChanged } from '../lib/hooks';
import { Field, InlineAlert, Input, Modal, Button } from './ui';

export function RenameModal({ file, open, onClose }) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open && file) {
      setName(file.name);
      setError('');
      setSaving(false);
    }
  }, [open, file?.id]);

  if (!file) return null;

  async function handleSubmit(event) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Enter a file name.');
      return;
    }
    if (trimmed === file.name) {
      onClose();
      return;
    }

    setSaving(true);
    setError('');
    try {
      const response = await api.patch(`/files/${file.id}`, { name: trimmed });
      toast.success('File renamed.');
      notifyFilesChanged();
      onClose();
      return response;
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'The file could not be renamed.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Rename file"
      description="Use a name that is easy to recognise later."
      size="sm"
      closeDisabled={saving}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="rename-file-form" loading={saving}>
            Save name
          </Button>
        </>
      }
    >
      <form id="rename-file-form" onSubmit={handleSubmit} className="space-y-4 pt-1" noValidate>
        {error ? <InlineAlert tone="error">{error}</InlineAlert> : null}
        <Field label="File name" htmlFor="rename-file-input" hint={`Keep the .${file.extension} extension so the file stays valid.`}>
          <Input
            id="rename-file-input"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (error) setError('');
            }}
            maxLength={200}
            autoFocus
            autoComplete="off"
            invalid={Boolean(error)}
          />
        </Field>
      </form>
    </Modal>
  );
}
