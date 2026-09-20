import { SPORT_GROUPS, SPORTS } from "@/lib/sports";
import { input } from "@/components/ui";

export function SportSelect({ defaultValue = "padel", name = "sport" }: { defaultValue?: string; name?: string }) {
  return (
    <select name={name} required defaultValue={defaultValue} className={input}>
      {SPORT_GROUPS.map((g) => (
        <optgroup key={g.label} label={g.label}>
          {g.items.map((k) => (
            <option key={k} value={k}>
              {SPORTS[k].emoji} {SPORTS[k].label}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}
