import Generator from '@/app/bracket-generator/generator';

export function FreeTournamentBracket() {
  return <section className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
    <header className="space-y-1 print:hidden">
      <h1 className="text-3xl font-bold tracking-tight">Free bracket generator</h1>
      <p className="text-sm text-muted-foreground">Add your teams, choose a format, and print your bracket.</p>
    </header>
    <Generator showTournamentSetup={false} />
  </section>;
}
