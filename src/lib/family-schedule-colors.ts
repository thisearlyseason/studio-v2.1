export function familyScheduleColors(children: readonly { id: string; firstName?: string }[]) {
  // Assign colors from the whole household before applying child or team filters.
  const palette = ['#175C91', '#973C16', '#196853', '#703D86', '#8B3155', '#62541C'];
  const household = [...children].sort((a, b) =>
    (a.firstName || '').localeCompare(b.firstName || '', 'en') || a.id.localeCompare(b.id));
  return new Map(household.map((child, index) => {
    const hue = (index * 137.508) * Math.PI / 180;
    const rgb = [0, 2, 4].map(offset => Math.round(85 + 48 * Math.cos(hue + offset)).toString(16).padStart(2, '0'));
    return [child.id, palette[index] || '#' + rgb.join('')] as const;
  }));
}
