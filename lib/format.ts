import { EQUIPMENT_LABELS, LAYOUT_LABELS, type Equipment, type Layout } from "./config";
import { formatHour, prettyDate } from "./time";
import type { SearchCriteria } from "./validation";

export const equipmentLabel = (e: string) => EQUIPMENT_LABELS[e as Equipment] ?? e;
export const layoutLabel = (l: string) => LAYOUT_LABELS[l as Layout] ?? l;

export function criteriaChips(c: Partial<SearchCriteria>): string[] {
  const chips: string[] = [];
  if (c.date) chips.push(prettyDate(c.date));
  if (c.fromHour !== undefined) chips.push(`from ${formatHour(c.fromHour)}`);
  if (c.capacity !== undefined) chips.push(`${c.capacity}+ ${c.capacity === 1 ? "person" : "people"}`);
  for (const e of c.equipment ?? []) chips.push(equipmentLabel(e));
  if (c.layout) chips.push(layoutLabel(c.layout));
  if (c.roomSlug) chips.push(`room: ${c.roomSlug}`);
  return chips;
}
