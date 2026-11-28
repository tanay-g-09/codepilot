"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { getToken, reposApi } from "@/lib/api";
import type { Repository } from "@/types";

/** Connect a GitHub repo by its "owner/name". Uses the existing POST /repos endpoint. */
export function ConnectRepoModal({ open, onClose, onConnected }: {
  open: boolean; onClose: () => void; onConnected: (repo: Repository) => void;
}) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const full = name.trim();
    if (!/^[\w.-]+\/[\w.-]+$/.test(full)) {
      setError("Use the format owner/repository, e.g. tanay-g-09/codepilot.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const repo = await reposApi.connect(getToken(), full);
      toast.success(`Connected ${repo.full_name}`);
      setName("");
      onConnected(repo);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to connect repository.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Connect a repository" description="CodePilot will analyze every new pull request in it.">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="repo-name" className="mb-1.5 block text-sm font-medium">Repository</label>
          <TextField id="repo-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="owner/repository-name" autoComplete="off" spellCheck={false} className="font-mono" />
          {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}><Plus className="h-4 w-4" />Connect</Button>
        </div>
      </form>
    </Modal>
  );
}
