// Parse the imported practice cards without changing saved plans or scheduled events.
export function seasonPractice(id: string, description: string, drillIds: string[]) {
  if (!/^bn-practice-\d{2}$/.test(id)) return null;
  const header = /^([^\n]+)\n(\d+) MIN\nObjective:\s*([\s\S]+?)\n(?=\d+ )/.exec(description);
  if (!header) return null;
  const [outline, cue] = description.slice(header[0].length).split(/\nKEY CUE:\s*/);
  if (!cue) return null;
  let elapsed = 0;
  const blocks = Array.from(outline.matchAll(/^(\d+) ([^\n]+)\n([\s\S]*?)(?=^\d+ |$(?![\s\S]))/gm), match => {
    const start = elapsed;
    elapsed += Number(match[1]);
    return { start, end: elapsed, minutes: Number(match[1]), title: match[2], cue: match[3].trim().replace(/\s+/g, ' ') };
  });
  if (blocks.length !== drillIds.length) return null;
  return { theme: header[1], minutes: Number(header[2]), objective: header[3].replace(/\s+/g, ' '), cue: cue.trim(), blocks };
}

export function drillSections(text: string) {
  const parts = /^EQUIPMENT:\s*([\s\S]+?)\nSetup:\s*([\s\S]+?)\nInstructions\n([\s\S]+?)\nCoaching points\n([\s\S]+?)\nProgression:\s*([\s\S]+)$/i.exec(text);
  if (!parts) return null;
  const clean = (s: string) => s.trim().replace(/\s+/g, ' ');
  return { equipment: clean(parts[1]).toLowerCase(), setup: clean(parts[2]), steps: parts[3].split(/^\d+\.\s+/m).filter(Boolean).map(clean),
    points: parts[4].split(/(?<=[.!?])\s*\n/).map(clean), progression: clean(parts[5]) };
}

// Additional coach demonstrations and ways to check the next repetition.
export const coachingNotes: Record<string, string> = {
  '01': 'Have the first pair demonstrate the route at walking speed. Watch the next pair from the side so you can see whether their knees and feet stay aligned on landing.',
  '02': 'Call one clock position twice. On the second call, ask the partner to point to the pivot foot and check that it stayed planted as the ball moved.',
  '03': 'Stand one arm’s length away as a passive defender. Let the attacker see which shoulder opens when you react to the jab, then have them rip past that side.',
  '04': 'Listen to the bounce rhythm before watching the hands. If one ball drifts in front of the player, slow the tempo until both bounces land beside the shoes.',
  '05': 'At the change of direction, have a partner hold up fingers beyond the cone. The dribbler calls the number while accelerating out of the crossover.',
  '06': 'Mark a recovery spot behind the attacker. After retreating, have the player face the defender and identify the open lane before moving forward again.',
  '07': 'Start the defender at half speed. Pause after the first two dribbles and ask which foot the attacker tried to get past. Replay the same matchup.',
  '08': 'Watch from the side for one set, then from behind the shooter for the next. Give one correction at a time and check it again from the same angle.',
  '09': 'Have the passer call the shooting spot before the pass. Watch whether the shooter prepares their feet before the catch and can land balanced on the spot.',
  '10': 'Place a cone just outside the elbow. Ask the shooter to stop on balance beside it, then freeze their landing long enough for a partner to check their feet.',
  '11': 'Have a teammate observe the routine on two attempts. After a miss, ask what stayed consistent in the routine before discussing the result.',
  '12': 'Start with one finish on each side at walking pace. Check that the player uses the outside hand and moves directly under the hoop to the other side.',
  '13': 'Use a stationary defender first so players can see the path around the body. Add a moving defender once the two steps are controlled on either side.',
  '14': 'Let a help defender show an upright hand without contesting. The guard should identify the release window before starting the drive, then repeat from the other side.',
  '15': 'Give each receiver a visible hand target. After a turnover, replay the same pass and ask whether the target, angle or timing changed.',
  '16': 'Walk one complete rotation before adding a second ball. Each passer points to their next corner before moving so the spacing stays clear.',
  '17': 'Give the defender two choices: step toward the ball or stay with the roller. Ask the ball handler what they saw before discussing the pass.',
  '18': 'Start close enough for controlled contact. On the shot, watch whether the defender locates the opponent before turning to find the ball.',
  '19': 'Stage an outlet receiver on each side. After securing the rebound, have the rebounder turn, locate the available target and deliver the pass before sprinting.',
  '20': 'Stand facing the line and change direction with a hand signal. Check the first push after each signal and reset the distance if players begin crossing their feet.',
  '21': 'Start the receiver in a live stance but delay the drive for one count. The defender should arrive balanced enough to slide in either direction.',
  '22': 'Freeze the possession after a reversal. Ask the nearest defender to identify the ball, their assignment and the help they would need on a drive.',
  '23': 'Walk the ball from wing to corner. Pause while it is in flight and have each defender point to their next spot before completing the shift.',
  '24': 'Mark the two outside lanes with cones. From behind the break, check whether the wings maintain width until a passing angle opens.',
  '25': 'Walk through the rotation after a shot before running live. Ask the outgoing group to point out who rebounds, who defends and who becomes the next outlet.',
  '26': 'After the first pass, briefly stop the group. Have the passer show the cut and the next teammate show the fill, then replay without the pause.',
  '27': 'Run the entry once against a defender who trails and once against a defender who jumps the passing lane. Have the guard name the read before resetting.',
  '28': 'Have the inbounder identify the first and second target before receiving the ball. On the next rep, deny the first option and watch how quickly they find the second.',
  '29': 'Start the press at walking pace. Freeze on the first trap and ask the ball handler to point to the middle outlet and a safe return pass.',
  '30': 'Finish in pairs. Each player names one action they can repeat next practice, and the partner describes where they saw it during today’s session.',
  '31': 'On a paint touch, pause and ask the nearest neutral passer to show a clear passing angle. Replay the possession with the defender free to help or stay home.',
  '32': 'Demonstrate each finish from the same approach so the difference is visible. Have the next player name the finish and repeat it from the opposite side.',
  '33': 'Alternate a short closeout and a hard closeout. Ask the receiver to identify the space available at the catch before explaining their shot or drive.',
  '34': 'From the side, watch where the bounce lands relative to the hip. Ask the player to keep that spot consistent for three bounces before changing hands.',
  '35': 'Have the receiver change the target hand between reps. Check whether the passer adjusts the release angle while keeping the ball outside the defender’s reach.',
  '36': 'Give one coach the job of watching the first contact and another player the job of watching the rebound. After the rep, compare those two observations.',
  '37': 'Pick one rotation to watch for the whole possession. On the whistle, return the ball to the pass that triggered it and replay that moment at game speed.',
  '38': 'Before the break starts, identify the two players defending the return trip. After the shot, check that the group switches roles without waiting for a whistle.',
  '39': 'Freeze with the ball at the high post. Ask the short-corner player to show a passing window and the weak-side player to identify the space left by the rotation.',
  '40': 'Choose one scoring constraint for the round. Between games, ask each team to describe a possession where that constraint changed an off-ball decision.',
  '41': 'Watch the landing from the front and the side. Have players hold their finish briefly so they can notice balance and alignment before adding movement.',
  '42': 'Have the scorer read the hole and target aloud before each attempt. At the end, ask the shooter which part of the routine held up on the toughest hole.',
};
