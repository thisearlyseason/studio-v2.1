"use client";

import { useRef, useState } from 'react';
import { doc, runTransaction } from '@/firebase/season-firestore';
import { z } from 'zod';
import { useAuth, useFirestore } from '@/firebase';
import { Button } from '@/components/ui/button';
import { validatePracticeDrill, validatePracticeTemplate, validatePracticeUrl } from '@/lib/practice-content-policy';

const id = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$/);
const entry = z.object({ id, title: z.string().trim().min(1).max(120), description: z.string().max(5000) });
const instructionLines = z.array(z.object({
      bullet: z.boolean(), runs: z.array(z.object({ text: z.string(), bold: z.boolean().optional(), italic: z.boolean().optional(), underline: z.boolean().optional() })),
    }));
const packSchema = z.object({
  format: z.literal('squad-practice-v1'),
  drills: z.array(entry.extend({
    estimatedTime: z.string().max(30).optional(),
    formattedInstructions: instructionLines.optional(),
    replaces: z.object({description: z.string(), formattedInstructions: instructionLines}).optional(),
    category: z.string().max(80).optional(),
    coverImageUrl: z.string().max(400000).regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/).optional(),
    videoUrl: z.string().refine(value => !validatePracticeUrl(value)).optional(),
  })).min(1).max(200),
  plans: z.array(entry.extend({ drillIds: z.array(id).min(1).max(200) })).max(200),
});

export function PracticePackImport({ teamId, teamName }: { teamId: string; teamName: string }) {
  const db = useFirestore();
  const auth = useAuth();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function importFile(file?: File) {
    if (!file || busy) return;
    setBusy(true);
    try {
      if (file.size > 6_000_000) throw new Error('Choose a practice pack smaller than 6 MB.');
      const parsed = packSchema.safeParse(JSON.parse(await file.text()));
      if (!parsed.success) throw new Error('Choose a Squad practice pack (.squad.json) with drills and practice plans.');
      const { drills, plans } = parsed.data;
      const ids = new Set(drills.map(drill => drill.id));
      if (ids.size !== drills.length || new Set(plans.map(plan => plan.id)).size !== plans.length) throw new Error('Each entry in the pack needs a unique ID.');
      for (const drill of drills) {
        const error = validatePracticeDrill(drill, []);
        if (error) throw new Error(error);
      }
      for (const plan of plans) {
        const error = validatePracticeTemplate(plan, drills);
        if (error || plan.drillIds.some(ref => !ids.has(ref))) throw new Error(error || 'A plan refers to a missing drill.');
      }
      const createdBy = auth.currentUser?.uid;
      if (!createdBy) throw new Error('Sign in to import into your team library.');
      const records = [
        ...drills.map(({replaces, ...data}) => ({ replaces, ref: doc(db, 'teams', teamId, 'drills', data.id), data })),
        ...plans.map(data => ({ ref: doc(db, 'teams', teamId, 'practice_templates', data.id), data })),
      ];
      const createdAt = new Date().toISOString();
      const result = await runTransaction(db, async tx => {
        const existing = await Promise.all(records.map(record => tx.get(record.ref)));
        let count = 0;
        let formatted = 0;
        let revised = 0;
        for (const [index, record] of records.entries()) {
          if (existing[index].exists()) {
            if (existing[index].get('practicePackEntry') !== record.data.id) throw new Error('An existing library entry uses an ID from this pack.');
            const data = record.data;
            if ('replaces' in record && record.replaces && 'formattedInstructions' in data && data.formattedInstructions) {
              const saved = instructionLines.safeParse(existing[index].get('formattedInstructions'));
              const matches = (description: string, lines: typeof data.formattedInstructions) =>
                existing[index].get('description') === description && saved.success && JSON.stringify(saved.data) === JSON.stringify(lines);
              if (matches(data.description, data.formattedInstructions)) continue;
              if (!matches(record.replaces.description, record.replaces.formattedInstructions)) throw new Error('Review newer edits to ' + data.title + ' before applying this revision.');
              tx.update(record.ref, { description: data.description, formattedInstructions: data.formattedInstructions });
              revised++;
              continue;
            }
            if ('formattedInstructions' in data && data.formattedInstructions && !existing[index].get('formattedInstructions') && existing[index].get('description') === data.description) {
              tx.update(record.ref, { formattedInstructions: data.formattedInstructions });
              formatted++;
            }
            continue;
          }
          tx.set(record.ref, { ...record.data, practicePackEntry: record.data.id, createdAt, createdBy, teamId });
          count++;
        }
        return { count, formatted, revised };
      });
      setMessage(`${teamName}: ${result.count} new entries.${result.revised ? ` Revised instructions on ${result.revised} drills.` : ''}${result.formatted ? ` Updated formatting on ${result.formatted} existing drills.` : ''} Library includes all ${drills.length} drills and ${plans.length} plans from this pack.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not import this pack.');
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }
  return <div>
    <Button variant="outline" disabled={busy} onClick={() => input.current?.click()}>{busy ? 'Importing…' : 'Import practice pack'}</Button>
    <input ref={input} hidden type="file" accept=".json,application/json" aria-label="Practice pack file" onChange={event => void importFile(event.target.files?.[0])} />
    {message && <p role="status" className="mt-2 text-sm">{message}</p>}
  </div>;
}
